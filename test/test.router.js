// const { expect } = require('chai');
// const sinon = require('sinon');
// const { describe, it, beforeEach } = require('mocha'); // Explicitly import Mocha globals

// // Assuming your router implementation is in 'router.js'
// // We expose createRouter and pathToRegex for testing purposes.
// const { createRouter, _pathToRegex: pathToRegex } = require('../index.js');


// describe('Router Core Functionality', () => {
//     let router;
//     let req;
//     let res;
//     let sendSpy;

//     // Middleware and Handlers for testing
//     const loggerMiddleware = (r, s, next) => {
//         r.logged = true;
//         next();
//     };
//     const authMiddleware = (r, s, next) => {
//         if (r.headers && r.headers.authorization === 'Bearer token') {
//             r.user = { id: 1 };
//             next();
//         } else {
//             s.send(401, 'Unauthorized');
//         }
//     };
//     const finalHandler = (r, s) => {
//         s.send(200, {
//             path: r.path,
//             method: r.method,
//             params: r.params,
//             logged: r.logged || false,
//             user: r.user || null
//         });
//     };
//     const nextDataHandler = (r, s, next, ...data) => {
//         s.send(200, { nextData: data });
//     };
//     const handlerWithError = (r, s, next) => {
//         throw new Error('Handler specific error');
//     };
//     const middlewareWithError = (r, s, next) => {
//         throw new Error('Middleware specific error');
//     };
//     const handlerNoNext = (r, s, next) => {
//         s.send(200, 'Handled without calling next');
//     };

//     beforeEach(() => {
//         router = createRouter();
//         req = { headers: {} };
//         res = {};
//         sendSpy = sinon.spy();
//         res.send = sendSpy; // Replace the send method with a spy
//     });

//     it('should initialize with empty route lists for all methods', () => {
//         expect(router._routes).to.be.an('object');
//         ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS', 'ALL'].forEach(method => {
//             expect(router._routes[method]).to.be.an('array').that.is.empty;
//         });
//     });

//     it('should add a GET route correctly', () => {
//         router.GET('/test', loggerMiddleware, finalHandler);
//         expect(router._routes.GET).to.have.lengthOf(1);
//         expect(router._routes.GET[0].pathString).to.equal('/test');
//         expect(router._routes.GET[0].middleware).to.include(loggerMiddleware);
//         expect(router._routes.GET[0].handler).to.equal(finalHandler);
//         expect(router._routes.GET[0].regex).to.be.an.instanceOf(RegExp);
//         expect(router._routes.GET[0].paramNames).to.be.an('array').that.is.empty;
//     });

//     it('should add an ALL route correctly', () => {
//         router.ALL('/any', finalHandler);
//         expect(router._routes.ALL).to.have.lengthOf(1);
//         expect(router._routes.ALL[0].pathString).to.equal('/any');
//     });

//     it('should handle an exact GET path successfully', () => {
//         router.GET('/hello', loggerMiddleware, finalHandler);
//         router.handle('GET', '/hello', req, res);

//         expect(sendSpy.calledOnce).to.be.true;
//         expect(sendSpy.calledWith(200)).to.be.true;
//         const responseBody = sendSpy.args[0][1];
//         expect(responseBody.path).to.equal('/hello');
//         expect(responseBody.method).to.equal('GET');
//         expect(responseBody.params).to.deep.equal({});
//         expect(responseBody.logged).to.be.true;
//     });

//     it('should handle an ALL method route for non-GET requests', () => {
//         router.ALL('/info', loggerMiddleware, finalHandler);
//         router.handle('POST', '/info', req, res);

//         expect(sendSpy.calledOnce).to.be.true;
//         expect(sendSpy.calledWith(200)).to.be.true;
//         const responseBody = sendSpy.args[0][1];
//         expect(responseBody.path).to.equal('/info');
//         expect(responseBody.method).to.equal('POST'); // Should reflect the request method
//     });

//     it('should prioritize specific method routes over ALL routes', () => {
//         const allHandler = sinon.spy((r, s) => s.send(200, 'ALL'));
//         const getHandler = sinon.spy((r, s) => s.send(200, 'GET'));

//         router.ALL('/overlap', allHandler);
//         router.GET('/overlap', getHandler);

//         router.handle('GET', '/overlap', req, res);
//         expect(getHandler.calledOnce).to.be.true;
//         expect(allHandler.notCalled).to.be.true;
//         expect(sendSpy.calledWith(200, 'GET')).to.be.true;

//         sendSpy.resetHistory(); // Reset spy for next assertion

//         router.handle('POST', '/overlap', req, res); // Use a different method to hit ALL
//         expect(getHandler.notCalled).to.be.true;
//         expect(allHandler.calledOnce).to.be.true;
//         expect(sendSpy.calledWith(200, 'ALL')).to.be.true;
//     });

//     it('should return 404 for non-existent routes', () => {
//         router.GET('/exists', finalHandler);
//         router.handle('GET', '/non-existent', req, res);
//         expect(sendSpy.calledOnce).to.be.true;
//         expect(sendSpy.calledWith(404)).to.be.true;
//         expect(sendSpy.args[0][1]).to.include('not found');
//     });

//     it('should stop middleware chain if res.send is called early', () => {
//         router.GET('/protected', authMiddleware, finalHandler);
//         req.headers.authorization = 'Invalid';
//         router.handle('GET', '/protected', req, res);

//         expect(sendSpy.calledOnce).to.be.true;
//         expect(sendSpy.calledWith(401, 'Unauthorized')).to.be.true;
//         expect(req.logged).to.be.undefined; // loggerMiddleware should not have run
//         // finalHandler should not have been called, so sendSpy won't be called again
//     });

//     it('should pass data via req object through middleware', () => {
//         router.GET('/data-test', loggerMiddleware, finalHandler);
//         router.handle('GET', '/data-test', req, res);
//         expect(sendSpy.args[0][1].logged).to.be.true;
//     });

//     it('should pass data via next() arguments to subsequent middleware/handler', () => {
//         const middlewarePassData = (r, s, next) => {
//             next('param1', 123);
//         };
//         router.GET('/next-data', middlewarePassData, nextDataHandler);
//         router.handle('GET', '/next-data', req, res);
//         expect(sendSpy.calledWith(200, { nextData: ['param1', 123] })).to.be.true;
//     });

//     it('should handle errors in middleware gracefully with 500 status', () => {
//         router.GET('/error-mw', middlewareWithError, finalHandler);
//         router.handle('GET', '/error-mw', req, res);
//         expect(sendSpy.calledOnce).to.be.true;
//         expect(sendSpy.calledWith(500)).to.be.true;
//         expect(sendSpy.args[0][1]).to.include('Middleware specific error');
//     });

//     it('should handle errors in handler gracefully with 500 status', () => {
//         router.GET('/error-handler', loggerMiddleware, handlerWithError);
//         router.handle('GET', '/error-handler', req, res);
//         expect(sendSpy.calledOnce).to.be.true;
//         expect(sendSpy.calledWith(500)).to.be.true;
//         expect(sendSpy.args[0][1]).to.include('Handler specific error');
//     });

//     it('should handle handler not calling next() and respond', () => {
//         router.GET('/no-next', handlerNoNext);
//         router.handle('GET', '/no-next', req, res);
//         expect(sendSpy.calledOnce).to.be.true;
//         expect(sendSpy.calledWith(200, 'Handled without calling next')).to.be.true;
//     });
// });

// describe('Router Path Matching (pathToRegex)', () => {

//     it('should correctly convert basic paths to regex and extract params', () => {
//         const { regex, paramNames } = pathToRegex('/users/:userId/products/:productId');
//         expect(regex).to.be.an.instanceOf(RegExp);
//         expect(paramNames).to.deep.equal(['userId', 'productId']);
//         expect(regex.source).to.equal('^\\/users\\/(?<userId>[^/]+)\\/products\\/(?<productId>[^/]+)\\/S?$'); // Trailing slash might vary based on impl
//         expect('/users/123/products/abc'.match(regex).groups).to.deep.equal({ userId: '123', productId: 'abc' });
//     });

//     it('should handle optional character quantifier (?)', () => {
//         const { regex } = pathToRegex('/ab?cd');
//         expect(regex.source).to.equal('^\\/ab?cd\\/?$');
//         expect('/acd'.match(regex)).to.exist;
//         expect('/abcd'.match(regex)).to.exist;
//         expect('/abbcd'.match(regex)).to.be.null;
//     });

//     it('should handle one-or-more character quantifier (+)', () => {
//         const { regex } = pathToRegex('/ab+cd');
//         expect(regex.source).to.equal('^\\/ab+cd\\/?$');
//         expect('/abcd'.match(regex)).to.exist;
//         expect('/abbcd'.match(regex)).to.exist;
//         expect('/acd'.match(regex)).to.be.null;
//     });

//     it('should handle zero-or-more character quantifier (*)', () => {
//         const { regex } = pathToRegex('/ab*cd');
//         expect(regex.source).to.equal('^\\/ab*cd\\/?$');
//         expect('/acd'.match(regex)).to.exist;
//         expect('/abcd'.match(regex)).to.exist;
//         expect('/abXcd'.match(regex)).to.exist;
//     });

//     it('should handle optional groups (())?', () => {
//         const { regex } = pathToRegex('/ab(cd)?e');
//         expect(regex.source).to.equal('^\\/ab(?:cd)?e\\/?$');
//         expect('/abe'.match(regex)).to.exist;
//         expect('/abcde'.match(regex)).to.exist;
//         expect('/abce'.match(regex)).to.be.null;
//     });

//     it('should handle parameters with custom regex', () => {
//         const { regex, paramNames } = pathToRegex('/user/:userId(\\d+)');
//         expect(paramNames).to.deep.equal(['userId']);
//         expect(regex.source).to.equal('^\\/user\\/(?<userId>\\d+)\\/?$');
//         expect('/user/123'.match(regex).groups.userId).to.equal('123');
//         expect('/user/abc'.match(regex)).to.be.null;
//     });

//     it('should handle parameters with literal hyphens and dots', () => {
//         let result = pathToRegex('/flights/:from-:to');
//         expect(result.paramNames).to.deep.equal(['from', 'to']);
//         expect(result.regex.source).to.equal('^\\/flights\\/(?<from>[^/]+)-(?<to>[^/]+)\\/?$');
//         expect('/flights/LAX-SFO'.match(result.regex).groups).to.deep.equal({ from: 'LAX', to: 'SFO' });

//         result = pathToRegex('/plantae/:genus.:species');
//         expect(result.paramNames).to.deep.equal(['genus', 'species']);
//         expect(result.regex.source).to.equal('^\\/plantae\\/(?<genus>[^/]+)\\.(?<species>[^/]+)\\/?$');
//         expect('/plantae/Prunus.persica'.match(result.regex).groups).to.deep.equal({ genus: 'Prunus', species: 'persica' });
//     });

//     it('should handle wildcard (*) correctly', () => {
//         const { regex, paramNames } = pathToRegex('/catchall/*');
//         expect(paramNames).to.deep.equal(['_wildcard']);
//         expect(regex.source).to.equal('^\\/catchall\\/(.*)');
//         expect('/catchall/foo'.match(regex)[1]).to.equal('foo');
//         expect('/catchall/foo/bar'.match(regex)[1]).to.equal('foo/bar');
//         expect('/catchall/'.match(regex)[1]).to.equal('');
//         expect('/catchall'.match(regex)[1]).to.equal(''); // Due to `(.*)` matching empty string
//     });
    
//     it('should handle direct RegExp objects', () => {
//         const customRegex = new RegExp('^/foo$');
//         const { regex, paramNames } = pathToRegex(customRegex);
//         expect(regex).to.equal(customRegex);
//         expect(paramNames).to.deep.equal([]);
//         expect('/foo'.match(regex)).to.exist;
//         expect('/foobar'.match(regex)).to.be.null;
//     });

//     it('should handle regex literal strings', () => {
//         const { regex, paramNames } = pathToRegex('/a/');
//         expect(regex).to.be.an.instanceOf(RegExp);
//         expect(paramNames).to.deep.equal([]);
//         expect(regex.source).to.equal('a');
//         expect('/apple'.match(regex)).to.exist;
//         expect('/b'.match(regex)).to.be.null;
//     });
// });

// describe('Router req.params Population', () => {
//     let router;
//     let req;
//     let res;
//     let sendSpy;

//     beforeEach(() => {
//         router = createRouter();
//         req = { headers: {} };
//         res = {};
//         sendSpy = sinon.spy();
//         res.send = sendSpy;
//     });

//     it('should populate req.params for basic parameters', () => {
//         router.GET('/users/:userId', (r, s) => s.send(200, r.params));
//         router.handle('GET', '/users/123', req, res);
//         expect(sendSpy.args[0][1]).to.deep.equal({ userId: '123' });
//     });

//     it('should populate req.params for multiple parameters', () => {
//         router.GET('/products/:productId/reviews/:reviewId', (r, s) => s.send(200, r.params));
//         router.handle('GET', '/products/P001/reviews/R007', req, res);
//         expect(sendSpy.args[0][1]).to.deep.equal({ productId: 'P001', reviewId: 'R007' });
//     });

//     it('should populate req.params for parameters with custom regex', () => {
//         router.GET('/order/:orderId(\\d+)', (r, s) => s.send(200, r.params));
//         router.handle('GET', '/order/999', req, res);
//         expect(sendSpy.args[0][1]).to.deep.equal({ orderId: '999' });
//     });

//     it('should populate req.params for parameters with literal separators', () => {
//         router.GET('/route/:start-:end', (r, s) => s.send(200, r.params));
//         router.handle('GET', '/route/A-B', req, res);
//         expect(sendSpy.args[0][1]).to.deep.equal({ start: 'A', end: 'B' });
//     });

//     it('should populate req.params with wildcard value', () => {
//         router.GET('/files/*', (r, s) => s.send(200, r.params));
//         router.handle('GET', '/files/docs/report.pdf', req, res);
//         expect(sendSpy.args[0][1]).to.deep.equal({ wildcard: 'docs/report.pdf' });
//     });
// });

