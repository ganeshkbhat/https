// "Class" implementation for HTTPServer using prototypical inheritance
const http = require('http');
const https = require('https');
const net = require('net');
const { URL } = require('url');
const querystring = require('querystring');
const fs = require('fs'); // For HTTPS key/cert

const { ProtocolServer, ProtocolClient } = require('protocol-interfaces'); // Adjust the path if needed

// HTTP Server (Function Implementation)
function HTTPServer() {
  ProtocolServer.call(this, 'HTTP');
  this.server = null;
  this.config = {};
}

// Inherit prototype methods from ProtocolServer
HTTPServer.prototype = Object.create(ProtocolServer.prototype);
HTTPServer.prototype.constructor = HTTPServer;

HTTPServer.prototype.init = async function (config) {
  await ProtocolServer.prototype.init.call(this, config);
  this.config = config;
};

HTTPServer.prototype.listen = async function (port, address = '0.0.0.0') {
  const self = this;
  await ProtocolServer.prototype.listen.call(this, port, address);

  return new Promise((resolve, reject) => {
    const serverCallback = (req, res) => {
      let data = '';
      req.on('data', (chunk) => {
        data += chunk;
      });
      req.on('end', async () => {
        try {
          // Call the event handlers.
          self.handleConnection(req.socket); //maps to connect
          self.call('receive', req.socket, data); //maps to receive
          const responseData = await self.processMessage(req.socket, data, { req, res }); // Include req and res
          if (responseData !== undefined) {
            self.call('respond', req.socket, responseData, { req, res });
            if (typeof responseData === 'string') {
              res.end(responseData);
            }
            // else assume that the processMessage handler has handled the response
          }
        } catch (error) {
          console.error("error in request", error)
          res.statusCode = 500;
          res.end('Internal Server Error');
          self.call('error', error, 'requestHandler', req, res); //emit error
        }
      });
      req.on('error', (err) => {
        console.error("request error", err);
        self.call('error', err, 'requestError', req, res);
      })
    };

    if (this.config.ssl) {
      try {
        const sslOptions = {
          key: fs.readFileSync(this.config.ssl.key),
          cert: fs.readFileSync(this.config.ssl.cert),
          // Add other SSL options as needed (e.g., ca, passphrase)
        };
        self.server = https.createServer(sslOptions, serverCallback).listen(port, address, () => {
          console.log(`HTTPS server listening on ${address}:${port}`);
          resolve();
        });
      } catch (error) {
        console.error("Error setting up https", error);
        reject(error);
      }

    } else {
      self.server = http.createServer(serverCallback).listen(port, address, () => {
        console.log(`HTTP server listening on ${address}:${port}`);
        resolve();
      });
    }

    self.server.on('error', (err) => {
      console.error('HTTP(S) server error:', err);
      self.call('error', err, 'listen');
      reject(err);
    });
  });
};

HTTPServer.prototype.shutdown = async function () {
  await ProtocolServer.prototype.shutdown.call(this);
  const self = this;
  return new Promise((resolve) => {
    if (self.server) {
      self.server.close(() => {
        console.log('HTTP(S) server closed.');
        resolve();
      });
    } else {
      resolve();
    }
  });
};

/**
 * Creates a mock Express.js-like request object from a standard Node.js http.IncomingMessage.
 * This function aims to replicate common properties and methods found on an Express.js req object.
 *
 * @param {http.IncomingMessage} req - The original Node.js http.IncomingMessage object.
 * @param {any} [bodyData=null] - Pre-parsed request body data.
 * @returns {object} An object mimicking an Express.js request.
 */
function createExpressRequest(req, bodyData = null) {
  // Construct a full URL for easier parsing of path and query, assuming HTTP for simplicity.
  // In a real scenario, you'd check for HTTPS using req.socket.encrypted or X-Forwarded-Proto headers.
  const baseUrl = `http://${req.headers.host || 'localhost'}`;
  const fullUrl = new URL(req.url, baseUrl);

  // Parse query parameters from the URL's search string.
  const parsedQuery = querystring.parse(fullUrl.search.substring(1));

  // Helper to parse cookies from the 'Cookie' header
  const parseCookies = (cookieHeader) => {
    const cookies = {};
    if (cookieHeader) {
      cookieHeader.split(';').forEach(pair => {
        const [name, value] = pair.trim().split('=').map(s => s.trim());
        if (name && value) {
          cookies[name] = value;
        }
      });
    }
    return cookies;
  };

  const expressReq = {
    // Basic request properties
    method: req.method,
    url: req.url,           // The original request URL (e.g., '/path?query=value')
    path: fullUrl.pathname, // The path part of the URL (e.g., '/path')
    query: parsedQuery,     // Parsed query parameters as an object
    headers: req.headers,   // All request headers
    originalUrl: req.url,   // Alias for url, common in Express
    protocol: 'http',       // Determined from the request (simplified here)
    hostname: fullUrl.hostname,
    ip: req.connection.remoteAddress, // Client's IP address
    cookies: parseCookies(req.headers.cookie), // Parsed cookies

    // Body and parameters (initially empty, populated by middleware/routing)
    params: {},             // Route parameters (e.g., from /users/:id)
    body: bodyData || {},   // Parsed request body

    // Mock session object (in a real app, this would be managed by session middleware)
    session: {},

    // Express-like methods
    /**
     * Get a request header. Case-insensitive.
     * @param {string} headerName - The name of the header.
     * @returns {string|undefined} The header value or undefined if not found.
     */
    get: function (headerName) {
      return this.headers[headerName.toLowerCase()];
    },

    /**
     * Check if the incoming request's `Content-Type` header matches the given type.
     * @param {string} type - The content type to check against (e.g., 'json', 'html', 'text/plain').
     * @returns {boolean} True if the content type matches, false otherwise.
     */
    is: function (type) {
      const contentType = this.headers['content-type'];
      if (!contentType) {
        return false;
      }
      // Simple check for inclusion. Express's req.is is more robust.
      return contentType.toLowerCase().includes(type.toLowerCase());
    },

    /**
     * Get or set a route parameter.
     * @param {string} name - The name of the parameter.
     * @param {any} [value] - If provided, sets the parameter.
     * @returns {any} The parameter value if getting, or the request object if setting.
     */
    param: function (name, value) {
      if (value === undefined) {
        return this.params[name];
      } else {
        this.params[name] = value;
        return this; // For chaining, like Express
      }
    },

    // Add a mock `accepts` method for content negotiation (simplified)
    accepts: function (types) {
      const acceptHeader = this.headers['accept'];
      if (!acceptHeader) return false;
      const acceptedTypes = acceptHeader.split(',').map(t => t.trim().toLowerCase());
      for (const type of Array.isArray(types) ? types : [types]) {
        if (acceptedTypes.includes(type.toLowerCase()) || acceptedTypes.includes('*/*')) {
          return type;
        }
      }
      return false;
    }
  };
  return expressReq;
}

/**
 * Adding Start Time Middleware to request object
 *
 * @param {*} req
 * @param {*} res
 * @param {*} next
 */
const requestStartTime = (req, res, next) => {
  req.startTime = Date.now();
  req.startTime = Date.now();
  next();
};

/**
 * Middleware to parse JSON body for POST/PUT/PATCH requests
 *
 * @param {*} req
 * @param {*} res
 * @param {*} next
 */
const jsonBodyParser = (req, res, next) => {
    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
        let body = '';
        req.on('data', chunk => {
            body += chunk.toString(); // Collect the data chunks
        });
        req.on('end', () => {
            try {
                req.body = body ? JSON.parse(body) : {};
                next();
            } catch (e) {
                console.error('Error parsing JSON body:', e);
                res.send(400, { message: 'Bad Request: Invalid JSON body' });
            }
        });
    } else {
        next(); // Not a method that requires body parsing, proceed
    }
};


// 
// const server = http.createServer((req, res) => {
//     let body = [];
//     req.on('data', (chunk) => {
//         body.push(chunk);
//     }).on('end', () => {
//         const bodyData = Buffer.concat(body).toString();
//         let parsedBody = {};
// 
//         // Basic body parsing (for application/json and application/x-www-form-urlencoded)
//         if (req.headers['content-type'] === 'application/json') {
//             try {
//                 parsedBody = JSON.parse(bodyData);
//             } catch (error) {
//                 console.error("JSON Parse Error:", error);
//                 // Handle JSON parse error, don't crash.
//                 parsedBody = {}; // Set to empty object on error
//             }
//         } else if (req.headers['content-type'] === 'application/x-www-form-urlencoded') {
//             parsedBody = querystring.parse(bodyData);
//         } else {
//             // No body parsing. Leave as is.
//             parsedBody = bodyData;
//         }
//         const expressReq = createExpressRequest(req, parsedBody);
// 
//         // Simulate Express routing (very basic)
//         if (expressReq.url === '/test' && expressReq.method === 'GET') {
//             res.writeHead(200, { 'Content-Type': 'text/plain' });
//             res.end('Test endpoint hit!\n' + JSON.stringify(expressReq.query, null, 2));
//         } else if (expressReq.url === '/post' && expressReq.method === 'POST') {
//              res.writeHead(200, { 'Content-Type': 'application/json' });
//              res.end(JSON.stringify({ message: 'Post endpoint',  requestBody: expressReq.body }, null, 2));
//         } else if (expressReq.url.startsWith('/params/') && expressReq.method === 'GET'){
//             const id = expressReq.url.split('/')[2]; // Very basic parameter parsing
//             expressReq.params.id = id;
//             res.writeHead(200, { 'Content-Type': 'text/plain' });
//             res.end(`Params endpoint hit, ID: ${id}\n` + JSON.stringify(expressReq.params, null, 2));
//         }
//          else if (expressReq.url === '/cookies' && expressReq.method === 'GET') {
//             res.writeHead(200, { 'Content-Type': 'application/json' });
//             res.end(JSON.stringify({ cookies: expressReq.cookies }, null, 2));
//         }
//         else {
//             res.writeHead(404, { 'Content-Type': 'text/plain' });
//             res.end('404 Not Found');
//         }
//     });
// });
// 
// server.listen(3000, () => {
//     console.log('Server listening on port 3000');
// });
// 


function Router() {

  /**
 * Escapes special characters in a string for use in a regular expression.
 * @param {string} str The string to escape.
 * @returns {string} The escaped string.
 */
  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // $& means the matched substring
  }

  /**
   * Converts an Express.js-style path string or a RegExp object into a compiled regular expression
   * and extracts parameter names.
   *
   * Handles:
   * - Direct RegExp objects
   * - Regex literal strings like /a/ or /.*fly$/
   * - Exact paths: /users
   * - Path parameters: /users/:id
   * - Optional path parameters: /files/:name.:ext?
   * - Custom regex for parameters: /user/:userId(\\d+)
   * - Wildcards: /api/* (captures rest of the path, including slashes)
   * - Character quantifiers in paths: /ab?cd, /ab+cd, /ab*cd
   * - Optional groups: /ab(cd)?e
   * - Literal hyphens/dots in parameters: /flights/:from-:to, /plantae/:genus.:species
   *
   * @param {string|RegExp} pathPattern The route path pattern.
   * @returns {{regex: RegExp, paramNames: string[]}} An object containing the compiled RegExp and an array of parameter names.
   * @throws {Error} If the path pattern is invalid.
   */
  function pathToRegex(pathPattern) {
    const paramNames = [];

    // --- Case 1: Direct Regular Expression (already compiled or string literal) ---
    if (pathPattern instanceof RegExp) {
      // If already a compiled regex, use as is. No named parameters extracted this way.
      return { regex: pathPattern, paramNames: [] };
    }

    if (typeof pathPattern === 'string' && pathPattern.startsWith('/') && pathPattern.endsWith('/') && pathPattern.length > 1) {
      // If it's a string that looks like a regex literal, compile it.
      // No named parameters from this type unless explicitly handled by the regex.
      try {
        return { regex: new RegExp(pathPattern.slice(1, -1)), paramNames: [] };
      } catch (e) {
        throw new Error(`Invalid regular expression in path string '${pathPattern}': ${e.message}`);
      }
    }

    // --- Case 2: Express-style Path String ---
    const regexParts = ['^']; // Anchor to the beginning of the string
    let i = 0;

    while (i < pathPattern.length) {
      const char = pathPattern[i];

      if (char === '\\') { // Handle escaped characters (e.g., \?)
        if (i + 1 < pathPattern.length) {
          regexParts.push(escapeRegExp(pathPattern[i + 1]));
          i += 2;
        } else {
          throw new Error("Incomplete escape sequence at end of path pattern.");
        }
      } else if (char === ':') { // Route Parameter: :paramName or :paramName(\d+) or :paramName?
        i += 1;
        const paramStart = i;
        // Read parameter name (alphanumeric and underscore)
        while (i < pathPattern.length && (/[a-zA-Z0-9_]/.test(pathPattern[i]))) {
          i += 1;
        }
        const paramName = pathPattern.slice(paramStart, i);

        let customRegexContent = '[^/]+'; // Default: any characters except a slash

        // Check for custom regex like :id(\d+)
        if (i < pathPattern.length && pathPattern[i] === '(') {
          let parenDepth = 0;
          const regexContentStart = i + 1;
          i += 1;
          while (i < pathPattern.length) {
            if (pathPattern[i] === '(') parenDepth++;
            else if (pathPattern[i] === ')') {
              if (parenDepth === 0) break; // Found closing paren for this group
              parenDepth--;
            }
            i++;
          }

          if (i === pathPattern.length || pathPattern[i] !== ')') {
            throw new Error(`Unclosed parenthesis in custom regex for param '${paramName}'`);
          }

          customRegexContent = pathPattern.slice(regexContentStart, i);
          i++; // Move past ')'
        }

        let isOptionalToken = false;
        if (i < pathPattern.length && pathPattern[i] === '?') {
          isOptionalToken = true;
          i++;
        }

        paramNames.push(paramName);

        // Construct the regex for the parameter using named capture groups
        let regexPart = `(?<${paramName}>${customRegexContent})`;
        if (isOptionalToken) {
          // If parameter itself is optional, we make the capture group optional.
          // This handles cases like /files/:name.:ext? where .ext is optional
          // More complex for /foo/:bar? where /bar segment is optional,
          // but this covers direct '?' after param.
          regexPart += '?';
        }
        regexParts.push(regexPart);

      } else if (char === '*') { // Wildcard (splat parameter like /api/*)
        i += 1;
        paramNames.push('_wildcard'); // Use a generic name for captures by '*'
        regexParts.push('(.*)'); // Matches any characters (including slashes) zero or more times
        // For simplicity, if '*' is found, it usually means capture the rest.
        // A more robust implementation might allow /foo/*/bar.
      } else if (char === '(') { // Grouping: (segment) or (segment)?
        let parenDepth = 0;
        const groupContentStart = i + 1;
        i += 1;
        while (i < pathPattern.length) {
          if (pathPattern[i] === '(') parenDepth++;
          else if (pathPattern[i] === ')') {
            if (parenDepth === 0) break; // Found closing paren for this group
            parenDepth--;
          }
          i++;
        }

        if (i === pathPattern.length || pathPattern[i] !== ')') {
          throw new Error(`Unclosed parenthesis in group: ${pathPattern}`);
        }

        const groupContent = pathPattern.slice(groupContentStart, i);
        i++; // Move past ')'

        let isOptionalGroup = false;
        if (i < pathPattern.length && pathPattern[i] === '?') {
          isOptionalGroup = true;
          i++;
        }

        // Wrap in a non-capturing group (?:...)
        if (isOptionalGroup) {
          regexParts.push(`(?:${groupContent})?`);
        } else {
          regexParts.push(`(?:${groupContent})`);
        }

      } else if (['?', '+', '*'].includes(char)) { // Quantifiers directly after a character or group
        // These apply to the *last* item added to regexParts.
        if (regexParts.length === 0 || regexParts[regexParts.length - 1].startsWith('^')) {
          throw new Error(`Quantifier '${char}' found at start of path or invalid position.`);
        }

        // Append quantifier to the last regex part
        regexParts[regexParts.length - 1] += char;
        i++;

      } else { // Literal character: escape it
        regexParts.push(escapeRegExp(char));
        i++;
      }
    }

    // Final assembly:
    let compiledRegexStr = regexParts.join('');

    // Add optional trailing slash and end anchor, unless already handled by a wildcard at the end.
    if (!pathPattern.endsWith('*')) {
      // Only add trailing slash and end anchor if not already handled by a quantifier or group at the very end
      const lastPart = regexParts[regexParts.length - 1] || '';
      if (!lastPart.endsWith('?') && !lastPart.endsWith('+') && !lastPart.endsWith('*')) {
        compiledRegexStr += '\\/?';
      }
      compiledRegexStr += '$';
    }

    // Handle the special case for root path '/'
    if (pathPattern === '/') {
      compiledRegexStr = '^\\/?$'; // Matches '/' or empty string (if normalized)
    }

    try {
      return { regex: new RegExp(compiledRegexStr), paramNames: paramNames };
    } catch (e) {
      throw new Error(`Failed to compile regex for path '${pathPattern}': ${e.message} -> Regex: ${compiledRegexStr}`);
    }
  }

  /**
   * Creates a new router instance.
   * @returns {object} The router object with route definition and handling methods.
   */
  function createRouter() {

    const routes = {
      'GET': [], 'POST': [], 'PUT': [], 'DELETE': [],
      'PATCH': [], 'HEAD': [], 'OPTIONS': [],
      'ALL': []
    };

    /**
     * Adds a route to the router.
     * @param {string} method The HTTP method (e.g., 'GET', 'POST', 'ALL').
     * @param {string|RegExp} pathPattern The path pattern for the route.
     * @param {...Function} args Middleware functions and the final handler.
     */
    const addRoute = (method, pathPattern, ...args) => {
      if (!args.length) {
        throw new Error("A route must have at least a handler function.");
      }

      const middleware = args.slice(0, -1);
      const handler = args[args.length - 1];

      if (typeof handler !== 'function') {
        throw new TypeError("The last argument in a route must be a callable handler function.");
      }

      for (const mw of middleware) {
        if (typeof mw !== 'function') {
          throw new TypeError("All middleware arguments must be callable functions.");
        }
      }

      // Convert the Express-style path to a compiled regex and get parameter names
      const { regex, paramNames } = pathToRegex(pathPattern);

      // Store route information: {pathString, regex, paramNames, middleware, handler}
      routes[method.toUpperCase()].push({
        pathString: pathPattern, // Store original path for debugging/info
        regex: regex,
        paramNames: paramNames,
        middleware: middleware,
        handler: handler
      });
    };

    /**
     * Handles an incoming request.
     * @param {string} method The HTTP method of the request.
     * @param {string} requestPath The path of the request.
     * @param {object} [req={}] The request object (will be mutated).
     * @param {object} [res={}] The response object (will be mutated).
     * @returns {object} The final response object.
     */
    const handle = (method, requestPath, req = {}, res = {}) => {
      const normalizedMethod = method.toUpperCase();

      req.method = req.method || normalizedMethod;
      req.path = requestPath;
      req.headers = req.headers || {};
      req.params = {}; // Initialize params dictionary for captures

      res._responseSent = false; // Internal flag to track if response was sent

      // Response send function for handlers/middleware
      res.send = (status = 200, body = "") => {
        res.status = status;
        res.body = body;
        res._responseSent = true;
      };

      // --- Route Matching Logic ---
      let matchedRouteInfo = null;

      // Normalize incoming requestPath for consistent matching (remove trailing slash unless it's just '/')
      const normalizedRequestPath = requestPath === '/' ? '/' : requestPath.replace(/\/+$/, '');

      // Order of checking: specific method routes first, then ALL routes
      const methodsToCheck = [normalizedMethod];
      if (normalizedMethod !== 'ALL') {
        methodsToCheck.push('ALL');
      }

      for (const checkMethod of methodsToCheck) {
        for (const routeEntry of routes[checkMethod] || []) {
          const match = routeEntry.regex.exec(normalizedRequestPath);

          if (match) {
            matchedRouteInfo = routeEntry;
            // console.log(`  --> Matched route: '${routeEntry.pathString}' (Method: ${checkMethod}) for Request Path: '${requestPath}'`);

            // Extract parameters and add to req.params
            if (match.groups) { // ES2018+ for named capture groups
              for (const name in match.groups) {
                if (match.groups[name] !== undefined) {
                  req.params[name] = match.groups[name];
                }
              }
            }

            // Handle positional wildcards if '_wildcard' was used in paramNames
            // If the regex has a (.*) for wildcard and it's captured
            const wildcardIndex = routeEntry.paramNames.indexOf('_wildcard');
            if (wildcardIndex !== -1 && match[wildcardIndex + 1] !== undefined) {
              // match[0] is the full match, match[1] is the first capture group etc.
              // named groups also appear in match array by index
              // It's safer to use the index based on paramNames

              // If it's a simple (.*) without named groups, it would be match[1]
              // If it's a mix, it's more complex. For simplicity, assume (.*) is last if present.

              // A more robust way would be to map match indices to paramNames.
              // For this implementation, match.groups covers named, and if '_wildcard'
              // is present and match.groups doesn't have a 'wildcard' key,
              // we can try to find it positionally.

              // Given we use named groups `(?<name>...)` for params, if `_wildcard` is present,
              // it corresponds to a non-named `(.*)` group.
              // Its index will be `paramNames.filter(n => n !== '_wildcard').length + 1` (1-indexed for match array)

              const actualWildcardValue = match[routeEntry.paramNames.filter(n => n !== '_wildcard').length + 1];
              if (actualWildcardValue !== undefined) {
                req.params.wildcard = actualWildcardValue;
              } else if (match[match.length - 1] !== undefined) { // Fallback: last captured group
                req.params.wildcard = match[match.length - 1];
              }
            }

            break; // Found a match, stop searching for this request
          }
        }
        if (matchedRouteInfo) {
          break; // Found a match across all checkMethods, stop
        }
      }

      // If no route was matched
      if (matchedRouteInfo === null) {
        res.status = 404;
        res.body = `Error: Route '${requestPath}' for method ${method} not found.`;
        res._responseSent = true;
      }

      if (res._responseSent) {
        // Clean up internal flag and function before returning
        delete res._responseSent;
        delete res.send;
        return res;
      }

      // Proceed with middleware execution if a route was matched
      const chain = matchedRouteInfo.middleware.concat(matchedRouteInfo.handler);
      let currentIndex = 0;
      let nextArgsFromPreviousCall = [];

      /**
       * The `next()` function passed to middleware.
       * @param {...any} args Arguments to pass to the next middleware/handler.
       */
      const nextFunction = (...args) => {
        if (res._responseSent) {
          return;
        }

        nextArgsFromPreviousCall = args;

        if (currentIndex < chain.length) {
          const currentFunction = chain[currentIndex];
          currentIndex++;
          try {
            currentFunction(req, res, nextFunction, ...nextArgsFromPreviousCall);
          } catch (e) {
            console.error(`Error in middleware/handler for ${req.path}:`, e);
            if (!res._responseSent) {
              res.status = 500;
              res.body = `Internal Server Error: ${e.message}`;
              res._responseSent = true;
            }
          }
        } else {
          if (!res._responseSent) {
            res.status = 500;
            res.body = "No response sent by handler or previous middleware.";
            res._responseSent = true;
          }
        }
      };

      nextFunction(); // Start the middleware chain

      // Clean up internal flag and function before returning
      delete res._responseSent;
      delete res.send;

      return res;
    };

    // Public API for defining routes
    return {
      GET: (...args) => addRoute('GET', ...args),
      POST: (...args) => addRoute('POST', ...args),
      PUT: (...args) => addRoute('PUT', ...args),
      DELETE: (...args) => addRoute('DELETE', ...args),
      PATCH: (...args) => addRoute('PATCH', ...args),
      HEAD: (...args) => addRoute('HEAD', ...args),
      OPTIONS: (...args) => addRoute('OPTIONS', ...args),
      ALL: (...args) => addRoute('ALL', ...args),
      handle: handle,
      _routes: routes, // Expose for testing/debugging
      _pathToRegex: pathToRegex // Expose for testing/debugging
    };

  }

  // // --- Example Usage ---

  // // Middleware and Handlers
  // const loggerMiddleware = (req, res, next) => {
  //     console.log(`  [Middleware: Logger] ${req.method} ${req.path} - Params: ${JSON.stringify(req.params)}`);
  //     req.loggedAt = 'some_timestamp';
  //     next();
  // };

  // const authMiddleware = (req, res, next) => {
  //     if (req.headers.authorization === 'Bearer valid_token') {
  //         req.user = { id: '123', role: 'admin' };
  //         next("auth_success", req.user.id);
  //     } else {
  //         res.send(401, "Unauthorized");
  //     }
  // };

  // const handlerWithParams = (req, res) => {
  //     res.send(200, {
  //         path: req.path,
  //         method: req.method,
  //         params: req.params,
  //         loggedAt: req.loggedAt
  //     });
  // };

  // const flightHandler = (req, res) => {
  //     const { from, to } = req.params;
  //     res.send(200, `Flight from ${from} to ${to}.`);
  // };

  // const plantHandler = (req, res) => {
  //     const { genus, species } = req.params;
  //     res.send(200, `Plant: Genus=${genus}, Species=${species}.`);
  // };

  // const regexMatchHandler = (req, res) => {
  //     res.send(200, `Regex matched path: ${req.path}!`);
  // };

  // // Create a new router instance
  // const myRouter = createRouter();

  // // 1. Character-level quantifiers: ?, +, *
  // myRouter.GET('/ab?cd', loggerMiddleware, handlerWithParams); // Matches acd, abcd
  // myRouter.GET('/ab+cd', loggerMiddleware, handlerWithParams); // Matches abcd, abbcd, abbbcd
  // myRouter.GET('/ab*cd', loggerMiddleware, handlerWithParams); // Matches acd, abcd, abXcd, ab123cd

  // // 2. Optional groups: ( )?
  // myRouter.GET('/ab(cd)?e', loggerMiddleware, handlerWithParams); // Matches abe, abcde

  // // 3. Route parameters with custom regex: :param(\d+)
  // myRouter.GET('/user/:userId(\\d+)', loggerMiddleware, handlerWithParams); // userId must be digits
  // myRouter.GET('/item/:itemId([a-f0-9]{8})', loggerMiddleware, handlerWithParams); // itemId must be 8 hex chars

  // // 4. Literal hyphens and dots in route parameters:
  // myRouter.GET('/flights/:from-:to', loggerMiddleware, flightHandler);
  // myRouter.GET('/plantae/:genus.:species', loggerMiddleware, plantHandler);

  // // 5. Direct Regular Expression Routes:
  // myRouter.GET(/a/, loggerMiddleware, regexMatchHandler); // Matches anything with "a"
  // myRouter.GET(/.*fly$/, loggerMiddleware, regexMatchHandler); // Matches butterfly, dragonfly
  // myRouter.GET('/exact/regex/literal', loggerMiddleware, handlerWithParams); // Exact literal path string

  // // Wildcard
  // myRouter.GET('/catchall/*', loggerMiddleware, handlerWithParams); // Matches /catchall/foo, /catchall/foo/bar

  // // ALL method
  // myRouter.ALL('/info', loggerMiddleware, handlerWithParams); // Matches /info for any method

  // // --- Simulate incoming requests ---
  // console.log("\n--- Testing Character-level Quantifiers ---");
  // console.log(myRouter.handle('GET', '/acd').body);
  // console.log(myRouter.handle('GET', '/abcd').body);
  // console.log(myRouter.handle('GET', '/abbcd').body);
  // console.log(myRouter.handle('GET', '/abXcd').body);
  // console.log(myRouter.handle('GET', '/abe').body);
  // console.log(myRouter.handle('GET', '/abcde').body);
  // console.log(myRouter.handle('GET', '/abce').body); // Should be 404

  // console.log("\n--- Testing Route Parameters with Custom Regex ---");
  // console.log(myRouter.handle('GET', '/user/42').body);
  // console.log(myRouter.handle('GET', '/user/abc').body); // Should be 404
  // console.log(myRouter.handle('GET', '/item/abcdef12').body);
  // console.log(myRouter.handle('GET', '/item/abcxyz').body); // Should be 404

  // console.log("\n--- Testing Literal Separators in Route Parameters ---");
  // console.log(myRouter.handle('GET', '/flights/LAX-SFO').body);
  // console.log(myRouter.handle('GET', '/plantae/Prunus.persica').body);

  // console.log("\n--- Testing Direct Regular Expression Routes ---");
  // console.log(myRouter.handle('GET', '/apple').body);
  // console.log(myRouter.handle('GET', '/banana').body);
  // console.log(myRouter.handle('GET', '/b').body); // Should be 404
  // console.log(myRouter.handle('GET', '/butterfly').body);
  // console.log(myRouter.handle('GET', '/dragonfly').body);
  // console.log(myRouter.handle('GET', '/butterflyman').body); // Should NOT match /.*fly$
  // console.log(myRouter.handle('GET', '/exact/regex/literal').body);


  // console.log("\n--- Testing Wildcard ---");
  // console.log(myRouter.handle('GET', '/catchall/anything').body);
  // console.log(myRouter.handle('GET', '/catchall/nested/path').body);
  // console.log(myRouter.handle('GET', '/catchall/').body);
  // console.log(myRouter.handle('GET', '/catchall').body);


  // console.log("\n--- Testing ALL Method ---");
  // console.log(myRouter.handle('POST', '/info').body);
  // console.log(myRouter.handle('PUT', '/info').body);

  // console.log("\n--- Testing 404 (No Match) ---");
  // console.log(myRouter.handle('GET', '/nonexistent').body);
  // console.log(myRouter.handle('GET', '/users/profile').body);
  return createRouter();

}


// Example Usage:
async function runServers(callbacks, port, ipaddress, config) {

  // HTTP Server Example
  const httpServer = new HTTPServer();

  callbacks["processMessage"] = async function (socket, data, { req, res }) {

  }

  httpServer.on('init', callbacks["init"] || function (config) {
    console.log('HTTP Server initialized with config:', config);
  });

  httpServer.on('connect', callbacks["connect"] || function (socket) {
    console.log('HTTP Client connected:', socket.remoteAddress + ':' + socket.remotePort);
  });

  httpServer.on('receive', callbacks["receive"] || function (socket, data) {
    console.log('HTTP Received:', data.toString().substring(0, 200)); //first 200 chars
  });

  httpServer.on('processMessage', callbacks["processMessage"] || async function (socket, data, { req, res }) {
    console.log('HTTP processing message:', data.toString().substring(0, 200));
    // You can access the req and res objects here
    res.setHeader('Content-Type', 'text/html');
    return '<h1>Hello, World!</h1><p>You sent: ' + data.toString().substring(0, 50) + '</p>';
  });

  httpServer.on('respond', callbacks["respond"] || function (socket, response, { req, res }) {
    console.log('HTTP sending response:', response.substring(0, 200));
  });

  httpServer.onError(callbacks["error"] || function (err, eventName, ...args) {
    console.error(`[HTTP Server] Error in event "${eventName}":`, err, ...args);
  });

  await httpServer.init(config || { some: 'http config' });
  await httpServer.listen(port || 3000, ipaddress || "localhost");

  console.log(`Servers are running at port ${port} and ${ipaddress}`);
}

// runServers();

// HTTP Client (function implementation using prototypical inheritance)
function HTTPClient(options = {}) {
  ProtocolClient.call(this, 'HTTP');
  this.options = {
    method: 'GET',
    ...options,
  };
}

HTTPClient.prototype = Object.create(ProtocolClient.prototype);
HTTPClient.prototype.constructor = HTTPClient;

HTTPClient.prototype._connectToServer = async function (serverAddress, serverPort) {
  // HTTP doesn't have a persistent connection at the socket level in the same way as TCP.
  // Each request is a new "connection" in a sense, though keep-alive can reuse underlying sockets.
  // We'll perform the request within the send method.
  return Promise.resolve(); // Resolve immediately as the connection is per-request
};

HTTPClient.prototype.send = async function (requestOptions = {}, requestBody) {
  const options = {
    ...this.options,
    ...requestOptions,
    hostname: this.options.hostname || requestOptions.hostname,
    port: this.options.port || requestOptions.port,
    path: this.options.path || requestOptions.path || '/',
    protocol: this.options.protocol || requestOptions.protocol || 'http:',
  };

  const protocol = options.protocol === 'https:' ? https : http;

  return new Promise((resolve, reject) => {
    const req = protocol.request(options, (res) => {
      this.connection = req.socket; // Store the socket for potential reuse (keep-alive)
      this.call('connect', req.socket); // Simulate connect event

      let responseData = '';
      res.on('data', (chunk) => {
        responseData += chunk;
        this.call('receive', req.socket, chunk);
      });

      res.on('end', () => {
        this.call('disconnect', req.socket); // Simulate disconnect event
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: responseData,
        });
        this.connection = null;
      });

      res.on('error', (err) => {
        this.call('error', err, 'responseError', req.socket);
        reject(err);
        this.connection = null;
      });
    });

    req.on('error', (err) => {
      this.call('error', err, 'requestError', null);
      reject(err);
      this.connection = null;
    });

    this.call('send', null, { options, body: requestBody }); // No persistent connection yet

    if (requestBody) {
      req.write(requestBody);
    }
    req.end();
  });
};

HTTPClient.prototype.handshake = async function () {
  console.log('HTTP Client: No explicit handshake.');
  await this.call('handshake', this.connection);
};

HTTPClient.prototype.disconnect = async function () {
  console.log('HTTP Client: Disconnecting (ending request).');
  if (this.connection) {
    this.connection.end(); // Attempt to close the underlying socket (if keep-alive is not active)
    this.connection.destroy();
    this.connection = null;
    await this.call('disconnect', this.connection);
  } else {
    await this.call('disconnect', null);
  }
};

HTTPClient.prototype.sendRequest = async function (options, body) {
  return this.send(options, body);
};

// Example usage (same as before, but using the function implementations):
async function runClients(callbacks, config, data, options) {

  // // HTTP Client Example
  // const httpClient = new HTTPClient({
  //   hostname: 'jsonplaceholder.typicode.com',
  //   port: 443,
  //   protocol: 'https:',
  //   path: '/todos/1',
  //   method: 'GET',
  // });

  // httpClient.on('connect', callbacks["connect"] || function (socket) {
  //   console.log('HTTP Client: Socket connected.');
  // });

  // httpClient.on('send', callbacks["send"] || function (socket, message) {
  //   console.log('HTTP Client: Sending request:', message.options.method, message.options.path);
  //   if (message.body) {
  //     console.log('HTTP Client: Sending body:', message.body);
  //   }
  // });

  // httpClient.on('receive', callbacks["receive"] || function (socket, data) {
  //   // console.log('HTTP Client: Received data chunk:', data.toString());
  // });

  // httpClient.on('disconnect', callbacks["disconnect"] || function (socket) {
  //   console.log('HTTP Client: Socket disconnected.');
  // });

  // httpClient.onError(callbacks["error"] || function (err, eventName, ...args) {
  //   console.error(`[HTTP Client] Error in event "${eventName}":`, err, ...args);
  // });

  // try {
  //   const response = await httpClient.sendRequest();
  //   console.log('HTTP Client: Response Status Code:', response.statusCode);
  //   console.log('HTTP Client: Response Headers:', response.headers);
  //   console.log('HTTP Client: Response Data:', response.data);
  //   await httpClient.disconnect();
  // } catch (error) {
  //   console.error('HTTP Client request failed:', error);
  // }

  // Example POST request
  // const postClient = new HTTPClient(config || {
  //   hostname: 'jsonplaceholder.typicode.com',
  //   port: 443,
  //   protocol: 'https:',
  //   path: '/posts',
  //   method: 'POST',
  //   headers: {
  //     'Content-Type': 'application/json',
  //   },
  //   ...config
  // });

  const postClient = new HTTPClient(config || {
    port: 443,
    protocol: 'https:',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    ...config
  });

  httpClient.on('connect', callbacks["connect"] || function (socket) {
    console.log('HTTP Client: Socket connected.');
  });

  httpClient.on('send', callbacks["send"] || function (socket, message) {
    console.log('HTTP Client: Sending request:', message.options.method, message.options.path);
    if (message.body) {
      console.log('HTTP Client: Sending body:', message.body);
    }
  });

  httpClient.on('receive', callbacks["receive"] || function (socket, data) {
    // console.log('HTTP Client: Received data chunk:', data.toString());
  });

  httpClient.on('disconnect', callbacks["disconnect"] || function (socket) {
    console.log('HTTP Client: Socket disconnected.');
  });

  httpClient.onError(callbacks["error"] || function (err, eventName, ...args) {
    console.error(`[HTTP Client] Error in event "${eventName}":`, err, ...args);
  });

  try {
    // const postData = JSON.stringify(data || {
    //   title: 'foo',
    //   body: 'bar',
    //   userId: 1,
    // });
    const postData = JSON.stringify(data || {});
    const postResponse = await postClient.sendRequest(options || {}, postData);
    console.log('\nHTTP Client (POST) Response Status Code:', postResponse.statusCode);
    console.log('HTTP Client (POST) Response Data:', postResponse.data);
    await postClient.disconnect();
  } catch (error) {
    console.error('HTTP Client (POST) request failed:', error);
  }

}

// runClients();

module.exports = { HTTPClient, HTTPServer, runServers, runClients, Router, requestStartTime, jsonBodyParser };


