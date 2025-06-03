/**
 * Creates a new Express.js-like router instance.
 * @returns {object} A router object with methods like get, post, all, error, handle.
 */
function createRouter() {
    // Private state for this router instance, accessible via closure
    let routes = [];
    let errorHandler = _defaultErrorHandler; // Initialize with the default error handler

    // Regex to match route parameters (e.g., :param, :param(regex))
    const ROUTE_PARAM_REGEX = /^:([a-zA-Z_][a-zA-Z0-9_]*)(?:\(([^)]*)\))?$/;

    /**
     * Internal helper to convert an Express-like path string or a RegExp into a RegExp object
     * suitable for matching, and extract parameter names.
     * This function is 'private' to the createRouter scope.
     * @param {string|RegExp} path - The path definition.
     * @returns {{pathRegex: RegExp, paramNames: string[]}} - The compiled regex and extracted parameter names.
     */
    function _pathToRegex(path) {
        if (path instanceof RegExp) {
            return { pathRegex: path, paramNames: [] };
        }

        let paramNames = [];
        let regexParts = [];
        let i = 0;

        // Ensure the path starts with a slash, mimicking typical web routing behavior.
        // If the path is empty or just a wildcard, handle it specifically.
        let processedPath = path;
        if (processedPath === '') {
            processedPath = '/';
        } else if (!processedPath.startsWith('/') && processedPath !== '*') {
            processedPath = '/' + processedPath;
        }

        while (i < processedPath.length) {
            const char = processedPath[i];

            if (char === '/') {
                regexParts.push('\\/');
                i++;
            } else if (char === ':') {
                const paramStart = i;
                let paramEnd = i;
                while (paramEnd + 1 < processedPath.length && /[a-zA-Z0-9_]/.test(processedPath[paramEnd + 1])) {
                    paramEnd++;
                }
                const paramName = processedPath.substring(paramStart + 1, paramEnd + 1);
                paramNames.push(paramName);
                i = paramEnd + 1;

                if (i < processedPath.length && processedPath[i] === '(') {
                    const regexStart = i + 1;
                    let regexEnd = regexStart;
                    let parenCount = 1;
                    while (regexEnd < processedPath.length && parenCount > 0) {
                        if (processedPath[regexEnd] === '(') parenCount++;
                        if (processedPath[regexEnd] === ')') parenCount--;
                        regexEnd++;
                    }
                    if (parenCount === 0) {
                        const customRegex = processedPath.substring(regexStart, regexEnd - 1);
                        regexParts.push(`(${customRegex})`);
                        i = regexEnd;
                    } else {
                        regexParts.push('([^/]+)');
                        regexParts.push('\\(');
                    }
                } else {
                    regexParts.push('([^/]+)');
                }
            } else if (char === '(') {
                const groupStart = i;
                let groupEnd = i;
                let parenCount = 1;
                while (groupEnd + 1 < processedPath.length && parenCount > 0) {
                    groupEnd++;
                    if (processedPath[groupEnd] === '(') parenCount++;
                    if (processedPath[groupEnd] === ')') parenCount--;
                }

                if (parenCount === 0 && processedPath[groupEnd + 1] === '?') {
                    const groupContent = processedPath.substring(groupStart + 1, groupEnd);
                    let escapedGroupContent = '';
                    for (let k = 0; k < groupContent.length; k++) {
                        const gc = groupContent[k];
                        if (/[.+^${}()|[\]\\]/.test(gc)) {
                            escapedGroupContent += '\\' + gc;
                        } else {
                            escapedGroupContent += gc;
                        }
                    }
                    regexParts.push(`(?:${escapedGroupContent})?`);
                    i = groupEnd + 2;
                } else {
                    regexParts.push('\\' + char);
                    i++;
                }
            } else if (char === '*') {
                if (i === processedPath.length - 1 || (i + 1 < processedPath.length && processedPath[i + 1] === '/')) {
                    regexParts.push('(.*)');
                    paramNames.push('wildcard');
                    i++;
                } else {
                    regexParts.push(char);
                    i++;
                }
            } else {
                if (/[.+^${}()|[\]\\]/.test(char)) {
                    regexParts.push('\\' + char);
                } else {
                    regexParts.push(char);
                }
                i++;
            }
        }

        const finalRegexString = `^${regexParts.join('')}$`;
        const finalRegex = new RegExp(finalRegexString);

        return { pathRegex: finalRegex, paramNames: paramNames };
    }

    /**
     * Internal helper to add a route definition to the router's list.
     * This function is 'private' to the createRouter scope.
     * @param {string} method - The HTTP method (e.g., 'GET', 'POST', 'ALL').
     * @param {string|RegExp} path - The path pattern.
     * @param {Function[]} handlers - An array of middleware and handler functions.
     */
    function _addRoute(method, path, handlers) {
        const { pathRegex, paramNames } = _pathToRegex(path);
        routes.push({ method, pathRegex, paramNames, handlers });
    }

    /**
     * Helper to normalize handlers (single function or array) into an array.
     * This function is 'private' to the createRouter scope.
     * @param {Function|Function[]} handlers - The handler(s) to normalize.
     * @returns {Function[]} - An array of handlers.
     */
    function _normalizeHandlers(handlers) {
        if (!Array.isArray(handlers)) {
            return [handlers];
        }
        return handlers;
    }

    /**
     * The default error handler, used if no custom error handler is set.
     * This function is 'private' to the createRouter scope.
     * @param {Error} err - The error object.
     * @param {object} req - The request object.
     * @param {object} res - The response object.
     */
    function _defaultErrorHandler(err, req, res) {
        console.error('Unhandled error:', err);
        if (!res.headersSent) {
            res.status(500).send('Server Error');
        }
    }

    // The public API of the router instance
    const router = {
        /**
         * Defines a GET route.
         * @param {string|RegExp} path - The path pattern.
         * @param {...Function} handlers - Middleware and handler functions.
         */
        get(path, ...handlers) {
            _addRoute('GET', path, _normalizeHandlers(handlers));
        },

        /**
         * Defines a POST route.
         * @param {string|RegExp} path - The path pattern.
         * @param {...Function} handlers - Middleware and handler functions.
         */
        post(path, ...handlers) {
            _addRoute('POST', path, _normalizeHandlers(handlers));
        },

        /**
         * Defines a PUT route.
         * @param {string|RegExp} path - The path pattern.
         * @param {...Function} handlers - Middleware and handler functions.
         */
        put(path, ...handlers) {
            _addRoute('PUT', path, _normalizeHandlers(handlers));
        },

        /**
         * Defines a DELETE route.
         * @param {string|RegExp} path - The path pattern.
         * @param {...Function} handlers - Middleware and handler functions.
         */
        delete(path, ...handlers) {
            _addRoute('DELETE', path, _normalizeHandlers(handlers));
        },

        /**
         * Defines a PATCH route.
         * @param {string|RegExp} path - The path pattern.
         * @param {...Function} handlers - Middleware and handler functions.
         */
        patch(path, ...handlers) {
            _addRoute('PATCH', path, _normalizeHandlers(handlers));
        },

        /**
         * Defines an OPTIONS route.
         * @param {string|RegExp} path - The path pattern.
         * @param {...Function} handlers - Middleware and handler functions.
         */
        options(path, ...handlers) {
            _addRoute('OPTIONS', path, _normalizeHandlers(handlers));
        },

        /**
         * Defines a HEAD route.
         * @param {string|RegExp} path - The path pattern.
         * @param {...Function} handlers - Middleware and handler functions.
         */
        head(path, ...handlers) {
            _addRoute('HEAD', path, _normalizeHandlers(handlers));
        },

        /**
         * Defines routes for all HTTP methods on a given path.
         * @param {string|RegExp} path - The path pattern.
         * @param {...Function} handlers - Middleware and handler functions.
         */
        all(path, ...handlers) {
            const normalizedHandlers = _normalizeHandlers(handlers);
            ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD'].forEach(method => {
                _addRoute(method, path, normalizedHandlers);
            });
        },

        /**
         * Handles an incoming request, matching it against defined routes and executing middlewares/handlers.
         * @param {object} req - The request object (should have `method` and `url` properties).
         * @param {object} res - The response object (should have `status`, `send`, `json`, `headersSent` methods/properties).
         * @param {...any} args - Additional arguments to pass to middlewares and handlers.
         */
        async handle(req, res, ...args) {
            const method = req.method.toUpperCase();
            const url = req.url;
            const pathname = url.split('?')[0]; // Use pathname for matching

            let matchedRoute = null;
            let params = {};

            // Iterate through registered routes to find the first match
            for (const route of routes) { // Access 'routes' from closure
                if (route.method === method || route.method === 'ALL') {
                    const match = pathname.match(route.pathRegex);
                    if (match) {
                        matchedRoute = route;
                        // Extract parameters from the regex match
                        for (let i = 0; i < route.paramNames.length; i++) {
                            params[route.paramNames[i]] = match[i + 1];
                        }
                        break;
                    }
                }
            }

            if (!matchedRoute) {
                return res.status(404).send('Not Found');
            }

            req.params = params; // Attach extracted parameters to the request object

            const handlers = matchedRoute.handlers;
            let i = 0;

            const next = async (err) => {
                if (err) {
                    return errorHandler(err, req, res); // Access 'errorHandler' from closure
                }

                if (i < handlers.length) {
                    const handler = handlers[i++];
                    try {
                        await handler(req, res, next, ...args);
                    } catch (error) {
                        errorHandler(error, req, res); // Access 'errorHandler' from closure
                    }
                } else {
                    if (!res.headersSent) {
                        res.status(500).send('Internal Server Error: No response sent by handler.');
                    }
                }
            };

            next(); // Start the middleware chain
        },

        /**
         * Sets a custom error handler for the router.
         * @param {Function} handler - A function that takes (err, req, res) as arguments.
         */
        error(handler) {
            if (typeof handler !== 'function') {
                throw new Error('Error handler must be a function.');
            }
            errorHandler = handler; // Update 'errorHandler' in the closure
        }
    };

    return router;
}

module.exports = createRouter;


// // --- Example Usage ---
// 
// // 1. Create a new router instance
// const myRouter = createRouter(); // Call the factory function
// 
// // A simple logger middleware
// const loggerMiddleware = (req, res, next) => {
//     console.log(`[${req.method}] ${req.url} - Matched via: ${req.params ? JSON.stringify(req.params) : 'No params'}`);
//     next();
// };
// 
// // A handler that logs parameters
// const handlerWithParams = (req, res) => {
//     res.status(200).json({
//         message: `Route matched: ${req.url}`,
//         method: req.method,
//         params: req.params || {}
//     });
// };
// 
// const flightHandler = (req, res) => {
//     res.status(200).json({
//         message: `Flight from ${req.params.from} to ${req.params.to}`,
//         from: req.params.from,
//         to: req.params.to
//     });
// };
// 
// const plantHandler = (req, res) => {
//     res.status(200).json({
//         message: `Plant species: ${req.params.genus} ${req.params.species}`,
//         genus: req.params.genus,
//         species: req.params.species
//     });
// };
// 
// const regexMatchHandler = (req, res) => {
//     res.status(200).json({
//         message: `Regex route matched: ${req.url}`,
//         method: req.method,
//         params: req.params || {}
//     });
// };
// 
// 
// // 2. Define routes with various matching patterns (same as before)
// myRouter.get('/ab?cd', loggerMiddleware, handlerWithParams);
// myRouter.get('/ab+cd', loggerMiddleware, handlerWithParams);
// myRouter.get('/ab*cd', loggerMiddleware, handlerWithParams);
// myRouter.get('/ab(cd)?e', loggerMiddleware, handlerWithParams);
// myRouter.get('/user/:userId(\\d+)', loggerMiddleware, handlerWithParams);
// myRouter.get('/item/:itemId([a-f0-9]{8})', loggerMiddleware, handlerWithParams);
// myRouter.get('/flights/:from-:to', loggerMiddleware, flightHandler);
// myRouter.get('/plantae/:genus.:species', loggerMiddleware, plantHandler);
// myRouter.get(/a/, loggerMiddleware, regexMatchHandler);
// myRouter.get(/.*fly$/, loggerMiddleware, regexMatchHandler);
// myRouter.get('/exact/regex/literal', loggerMiddleware, handlerWithParams);
// myRouter.get('/catchall/*', loggerMiddleware, handlerWithParams);
// myRouter.get('/files/*', loggerMiddleware, handlerWithParams);
// myRouter.get('*', loggerMiddleware, handlerWithParams);
// myRouter.all('/info', loggerMiddleware, handlerWithParams);
//
// myRouter.get('/error-test',
//     (req, res, next) => {
//         console.log('Middleware for error-test');
//         throw new Error('Something went wrong in middleware!');
//     },
//     (req, res) => {
//         res.send('This should not be reached');
//     }
// );
//
// myRouter.get('/error-handler-test',
//     (req, res, next) => {
//         console.log('Middleware for error-handler-test');
//         next();
//     },
//     (req, res) => {
//         throw new Error('Something went wrong in the final handler!');
//     }
// );
//
// // 3. Define a custom error handler (same as before)
// myRouter.error((err, req, res) => {
//     console.error('Custom Error Handler (Functional):', err.message);
//     if (!res.headersSent) {
//         res.status(500).json({
//             status: 'error',
//             message: `A custom error occurred: ${err.message}`
//         });
//     }
// });
//
// // --- Simulate HTTP Requests (for testing) ---
// async function simulateRequest(method, url) {
//     const req = { method, url };
//     const res = {
//         _status: 200,
//         _data: null,
//         status: function(statusCode) {
//             this._status = statusCode;
//             return this;
//         },
//         send: function(data) {
//             this._data = data;
//             this.headersSent = true;
//             console.log(`[Simulated Response] Status: ${this._status}, Data: ${data}`);
//         },
//         json: function(data) {
//             this._data = JSON.stringify(data);
//             this.headersSent = true;
//             console.log(`[Simulated Response] Status: ${this._status}, JSON Data: ${JSON.stringify(data)}`);
//         },
//         headersSent: false
//     };
//
//     console.log(`\n--- Simulating ${method} ${url} ---`);
//     await myRouter.handle(req, res, 'extraArg1', 'extraArg2');
// }
//
// // Test cases (same as before)
// simulateRequest('GET', '/acd');
// simulateRequest('GET', '/abcd');
// simulateRequest('GET', '/abbcd');
// simulateRequest('GET', '/abXcd');
// simulateRequest('GET', '/abe');
// simulateRequest('GET', '/abcde');
// simulateRequest('GET', '/user/123');
// simulateRequest('GET', '/user/abc'); // Should not match
// simulateRequest('GET', '/item/abcdef01');
// simulateRequest('GET', '/item/invalid'); // Should not match
// simulateRequest('GET', '/flights/nyc-la');
// simulateRequest('GET', '/plantae/rosa.gallica');
// simulateRequest('GET', '/apple');
// simulateRequest('GET', '/butterfly');
// simulateRequest('GET', '/exact/regex/literal');
// simulateRequest('GET', '/catchall/foo');
// simulateRequest('GET', '/catchall/foo/bar');
// simulateRequest('GET', '/files/document.pdf');
// simulateRequest('GET', '/files/images/photo.jpg');
// simulateRequest('GET', '/some/random/path');
// simulateRequest('POST', '/info');
// simulateRequest('GET', '/info');
// simulateRequest('GET', '/non-existent-route');
// simulateRequest('GET', '/error-test');
// simulateRequest('GET', '/error-handler-test');
//
