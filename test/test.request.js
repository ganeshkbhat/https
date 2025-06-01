// Import necessary testing libraries
const { expect } = require('chai');
const sinon = require('sinon');
const { URL } = require('url');
const querystring = require('querystring');

const createExpressRequest = require('../request'); // Adjust path if needed


// // --- Start of createExpressRequest function (copied for self-containment in test file) ---
// /**
//  * Creates a mock Express.js-like request object from a standard Node.js http.IncomingMessage.
//  * This function aims to replicate common properties and methods found on an Express.js req object.
//  *
//  * @param {object} req - A mock http.IncomingMessage object.
//  * @param {any} [bodyData=null] - Pre-parsed request body data.
//  * @returns {object} An object mimicking an Express.js request.
//  */
// function createExpressRequest(req, bodyData = null) {
//     // Construct a full URL for easier parsing of path and query, assuming HTTP for simplicity.
//     // In a real scenario, you'd check for HTTPS using req.socket.encrypted or X-Forwarded-Proto headers.
//     const baseUrl = `http://${req.headers.host || 'localhost'}`;
//     const fullUrl = new URL(req.url, baseUrl);

//     // Parse query parameters from the URL's search string.
//     const parsedQuery = querystring.parse(fullUrl.search.substring(1));

//     // Helper to parse cookies from the 'Cookie' header
//     const parseCookies = (cookieHeader) => {
//         const cookies = {};
//         if (cookieHeader) {
//             cookieHeader.split(';').forEach(pair => {
//                 const [name, value] = pair.trim().split('=').map(s => s.trim());
//                 if (name && value) {
//                     cookies[name] = value;
//                 }
//             });
//         }
//         return cookies;
//     };

//     const expressReq = {
//         // Basic request properties
//         method: req.method,
//         url: req.url,           // The original request URL (e.g., '/path?query=value')
//         path: fullUrl.pathname, // The path part of the URL (e.g., '/path')
//         query: parsedQuery,     // Parsed query parameters as an object
//         headers: req.headers,   // All request headers
//         originalUrl: req.url,   // Alias for url, common in Express
//         protocol: 'http',       // Determined from the request (simplified here)
//         hostname: fullUrl.hostname,
//         ip: req.connection.remoteAddress, // Client's IP address
//         cookies: parseCookies(req.headers.cookie), // Parsed cookies

//         // Body and parameters (initially empty, populated by middleware/routing)
//         params: {},             // Route parameters (e.g., from /users/:id)
//         body: bodyData || {},   // Parsed request body

//         // Mock session object (in a real app, this would be managed by session middleware)
//         session: {},

//         // Express-like methods
//         /**
//          * Get a request header. Case-insensitive.
//          * @param {string} headerName - The name of the header.
//          * @returns {string|undefined} The header value or undefined if not found.
//          */
//         get: function (headerName) {
//             return this.headers[headerName.toLowerCase()];
//         },

//         /**
//          * Check if the incoming request's `Content-Type` header matches the given type.
//          * @param {string} type - The content type to check against (e.g., 'json', 'html', 'text/plain').
//          * @returns {boolean} True if the content type matches, false otherwise.
//          */
//         is: function (type) {
//             const contentType = this.headers['content-type'];
//             if (!contentType) {
//                 return false;
//             }
//             // Simple check for inclusion. Express's req.is is more robust.
//             return contentType.toLowerCase().includes(type.toLowerCase());
//         },

//         /**
//          * Get or set a route parameter.
//          * @param {string} name - The name of the parameter.
//          * @param {any} [value] - If provided, sets the parameter.
//          * @returns {any} The parameter value if getting, or the request object if setting.
//          */
//         param: function(name, value) {
//             if (value === undefined) {
//               return this.params[name];
//             } else {
//               this.params[name] = value;
//               return this; // For chaining, like Express
//             }
//         },

//         // Add a mock `accepts` method for content negotiation (simplified)
//         accepts: function(types) {
//             const acceptHeader = this.headers['accept'];
//             if (!acceptHeader) return false;
//             const acceptedTypes = acceptHeader.split(',').map(t => t.trim().toLowerCase());
//             for (const type of Array.isArray(types) ? types : [types]) {
//                 if (acceptedTypes.includes(type.toLowerCase()) || acceptedTypes.includes('*/*')) {
//                     return type;
//                 }
//             }
//             return false;
//         }
//     };
//     return expressReq;
// }
// // --- End of createExpressRequest function ---


// describe('createExpressRequest', () => {

//     // Mock a basic http.IncomingMessage object for testing
//     const mockHttpReq = (method, url, headers = {}, connection = {}) => ({
//         method,
//         url,
//         headers,
//         connection: {
//             remoteAddress: '127.0.0.1',
//             ...connection
//         }
//     });

//     it('should correctly parse a GET request with query parameters', () => {
//         const req = mockHttpReq('GET', '/users?id=123&name=John%20Doe');
//         const expressReq = createExpressRequest(req);

//         expect(expressReq.method).to.equal('GET');
//         expect(expressReq.url).to.equal('/users?id=123&name=John%20Doe');
//         expect(expressReq.path).to.equal('/users');
//         expect(expressReq.query).to.deep.equal({ id: '123', name: 'John Doe' });
//         expect(expressReq.originalUrl).to.equal('/users?id=123&name=John%20Doe');
//         expect(expressReq.protocol).to.equal('http');
//         expect(expressReq.hostname).to.equal('localhost');
//         expect(expressReq.ip).to.equal('127.0.0.1');
//         expect(expressReq.body).to.deep.equal({}); // GET requests typically have no body
//         expect(expressReq.params).to.deep.equal({}); // No route params initially
//     });

//     it('should correctly parse a POST request with JSON body', () => {
//         const jsonBody = { message: 'Hello', value: 123 };
//         const req = mockHttpReq('POST', '/data', { 'content-type': 'application/json', host: 'example.com' });
//         const expressReq = createExpressRequest(req, jsonBody);

//         expect(expressReq.method).to.equal('POST');
//         expect(expressReq.url).to.equal('/data');
//         expect(expressReq.path).to.equal('/data');
//         expect(expressReq.headers['content-type']).to.equal('application/json');
//         expect(expressReq.body).to.deep.equal(jsonBody);
//         expect(expressReq.hostname).to.equal('example.com');
//     });

//     it('should correctly parse a POST request with form-urlencoded body', () => {
//         const formBody = { field1: 'value1', field2: 'value with spaces' };
//         const req = mockHttpReq('POST', '/submit', { 'content-type': 'application/x-www-form-urlencoded' });
//         const expressReq = createExpressRequest(req, formBody);

//         expect(expressReq.method).to.equal('POST');
//         expect(expressReq.url).to.equal('/submit');
//         expect(expressReq.body).to.deep.equal(formBody);
//     });

//     it('should handle requests with no body', () => {
//         const req = mockHttpReq('GET', '/empty');
//         const expressReq = createExpressRequest(req);
//         expect(expressReq.body).to.deep.equal({});
//     });

//     it('should correctly parse cookies', () => {
//         const req = mockHttpReq('GET', '/', { 'cookie': 'session_id=abc123; user=testuser' });
//         const expressReq = createExpressRequest(req);
//         expect(expressReq.cookies).to.deep.equal({ session_id: 'abc123', user: 'testuser' });
//     });

//     it('should handle no cookies gracefully', () => {
//         const req = mockHttpReq('GET', '/');
//         const expressReq = createExpressRequest(req);
//         expect(expressReq.cookies).to.deep.equal({});
//     });

//     describe('req.get() method', () => {
//         it('should retrieve header values case-insensitively', () => {
//             const req = mockHttpReq('GET', '/', { 'Content-Type': 'application/json', 'X-Custom-Header': 'MyValue' });
//             const expressReq = createExpressRequest(req);

//             expect(expressReq.get('content-type')).to.equal('application/json');
//             expect(expressReq.get('Content-Type')).to.equal('application/json');
//             expect(expressReq.get('x-custom-header')).to.equal('MyValue');
//         });

//         it('should return undefined for non-existent headers', () => {
//             const req = mockHttpReq('GET', '/');
//             const expressReq = createExpressRequest(req);
//             expect(expressReq.get('non-existent')).to.be.undefined;
//         });
//     });

//     describe('req.is() method', () => {
//         it('should return true for matching content types', () => {
//             const req = mockHttpReq('POST', '/', { 'content-type': 'application/json; charset=utf-8' });
//             const expressReq = createExpressRequest(req, {});
//             expect(expressReq.is('json')).to.be.true;
//             expect(expressReq.is('application/json')).to.be.true;
//         });

//         it('should return false for non-matching content types', () => {
//             const req = mockHttpReq('POST', '/', { 'content-type': 'text/plain' });
//             const expressReq = createExpressRequest(req, {});
//             expect(expressReq.is('json')).to.be.false;
//             expect(expressReq.is('html')).to.be.false;
//         });

//         it('should return false if content-type header is missing', () => {
//             const req = mockHttpReq('POST', '/', {});
//             const expressReq = createExpressRequest(req, {});
//             expect(expressReq.is('json')).to.be.false;
//         });
//     });

//     describe('req.param() method', () => {
//         it('should get a parameter if it exists', () => {
//             const req = mockHttpReq('GET', '/');
//             const expressReq = createExpressRequest(req);
//             expressReq.params.id = 'testId';
//             expect(expressReq.param('id')).to.equal('testId');
//         });

//         it('should set a parameter and return the request object', () => {
//             const req = mockHttpReq('GET', '/');
//             const expressReq = createExpressRequest(req);
//             const result = expressReq.param('userId', 'newUserId');
//             expect(expressReq.params.userId).to.equal('newUserId');
//             expect(result).to.equal(expressReq); // Should return the request object for chaining
//         });

//         it('should return undefined if parameter does not exist and not setting', () => {
//             const req = mockHttpReq('GET', '/');
//             const expressReq = createExpressRequest(req);
//             expect(expressReq.param('nonExistent')).to.be.undefined;
//         });
//     });

//     describe('req.accepts() method', () => {
//         it('should return the matching type if accepted', () => {
//             const req = mockHttpReq('GET', '/', { 'accept': 'application/json, text/html' });
//             const expressReq = createExpressRequest(req);
//             expect(expressReq.accepts('json')).to.equal('json');
//             expect(expressReq.accepts('text/html')).to.equal('text/html');
//         });

//         it('should return the first matching type if multiple are accepted', () => {
//             const req = mockHttpReq('GET', '/', { 'accept': 'application/xml, application/json, text/html' });
//             const expressReq = createExpressRequest(req);
//             expect(expressReq.accepts(['html', 'json'])).to.equal('html'); // Order matters in the input array
//         });

//         it('should return the type if */* is accepted', () => {
//             const req = mockHttpReq('GET', '/', { 'accept': '*/*' });
//             const expressReq = createExpressRequest(req);
//             expect(expressReq.accepts('json')).to.equal('json');
//         });

//         it('should return false if no type is accepted', () => {
//             const req = mockHttpReq('GET', '/', { 'accept': 'application/xml' });
//             const expressReq = createExpressRequest(req);
//             expect(expressReq.accepts('json')).to.be.false;
//         });

//         it('should return false if accept header is missing', () => {
//             const req = mockHttpReq('GET', '/', {});
//             const expressReq = createExpressRequest(req);
//             expect(expressReq.accepts('json')).to.be.false;
//         });
//     });

//     it('should correctly set protocol to http', () => {
//         const req = mockHttpReq('GET', '/');
//         const expressReq = createExpressRequest(req);
//         expect(expressReq.protocol).to.equal('http');
//     });

//     it('should handle different host headers', () => {
//         const req = mockHttpReq('GET', '/', { host: 'api.example.com:8080' });
//         const expressReq = createExpressRequest(req);
//         expect(expressReq.hostname).to.equal('api.example.com');
//     });

//     it('should handle empty URL gracefully', () => {
//         const req = mockHttpReq('GET', '');
//         const expressReq = createExpressRequest(req);
//         expect(expressReq.url).to.equal('');
//         expect(expressReq.path).to.equal('/'); // Default path for empty URL
//         expect(expressReq.query).to.deep.equal({});
//     });

//     it('should handle URL with only path', () => {
//         const req = mockHttpReq('GET', '/dashboard');
//         const expressReq = createExpressRequest(req);
//         expect(expressReq.url).to.equal('/dashboard');
//         expect(expressReq.path).to.equal('/dashboard');
//         expect(expressReq.query).to.deep.equal({});
//     });
// });


describe('createExpressRequest', () => {

    let rawRequest;

    beforeEach(() => {
        // Reset rawRequest before each test to ensure isolation
        rawRequest = {
            method: 'GET',
            url: '/users/123?name=John&age=30',
            headers: {
                'Host': 'localhost:3000',
                'User-Agent': 'MochaTest/1.0',
                'Accept': 'application/json, text/html',
                'Content-Type': 'application/x-www-form-urlencoded',
                'X-Forwarded-For': '192.168.1.100',
                'X-Forwarded-Proto': 'http'
            },
            body: {} // Default empty body
        };
    });

    // --- Properties Tests ---
    describe('Properties', () => {
        it('should correctly set method', () => {
            rawRequest.method = 'POST';
            const req = createExpressRequest(rawRequest);
            expect(req.method).to.equal('POST');
            rawRequest.method = 'put'; // Test case-insensitivity
            const req2 = createExpressRequest(rawRequest);
            expect(req2.method).to.equal('PUT');
        });

        it('should correctly set url and originalUrl', () => {
            const req = createExpressRequest(rawRequest);
            expect(req.url).to.equal(rawRequest.url);
            expect(req.originalUrl).to.equal(rawRequest.url);
        });

        it('should correctly set path', () => {
            const req = createExpressRequest(rawRequest);
            expect(req.path).to.equal('/users/123');
        });

        it('should correctly parse query parameters', () => {
            const req = createExpressRequest(rawRequest);
            expect(req.query).to.deep.equal({ name: 'John', age: '30' });
            expect(req.query.name).to.equal('John');
        });

        it('should handle empty query parameters', () => {
            rawRequest.url = '/users/123';
            const req = createExpressRequest(rawRequest);
            expect(req.query).to.deep.equal({});
        });

        it('should correctly set body', () => {
            rawRequest.body = { key: 'value', num: 123 };
            const req = createExpressRequest(rawRequest);
            expect(req.body).to.deep.equal({ key: 'value', num: 123 });
        });

        it('should correctly set headers (normalized internally)', () => {
            rawRequest.headers = {
                'Content-Type': 'application/json',
                'X-Custom-Header': 'MyValue'
            };
            const req = createExpressRequest(rawRequest);
            // Check internal normalized headers directly
            expect(req.headers['content-type']).to.equal('application/json');
            expect(req.headers['x-custom-header']).to.equal('MyValue');
        });

        it('should correctly set hostname', () => {
            const req = createExpressRequest(rawRequest);
            expect(req.hostname).to.equal('localhost');

            rawRequest.headers.Host = 'api.example.com:8080';
            const req2 = createExpressRequest(rawRequest);
            expect(req2.hostname).to.equal('api.example.com');
        });

        it('should correctly set default ip if not provided', () => {
            const req = createExpressRequest(rawRequest);
            expect(req.ip).to.equal('127.0.0.1');
        });

        it('should set provided ip', () => {
            rawRequest.ip = '10.0.0.5';
            const req = createExpressRequest(rawRequest);
            expect(req.ip).to.equal('10.0.0.5');
        });

        it('should correctly set protocol', () => {
            const req = createExpressRequest(rawRequest);
            expect(req.protocol).to.equal('http');

            rawRequest.protocol = 'https';
            const req2 = createExpressRequest(rawRequest);
            expect(req2.protocol).to.equal('https');
        });

        it('should correctly set secure based on protocol', () => {
            const req = createExpressRequest(rawRequest); // default http
            expect(req.secure).to.be.false;

            rawRequest.protocol = 'https';
            const req2 = createExpressRequest(rawRequest);
            expect(req2.secure).to.be.true;
        });

        it('should correctly set secure based on X-Forwarded-Proto header', () => {
            rawRequest.protocol = 'http'; // explicitly http
            rawRequest.headers['X-Forwarded-Proto'] = 'https';
            const req = createExpressRequest(rawRequest);
            expect(req.secure).to.be.true; // X-Forwarded-Proto overrides default protocol for secure check

            rawRequest.headers['X-Forwarded-Proto'] = 'http';
            const req2 = createExpressRequest(rawRequest);
            expect(req2.secure).to.be.false;
        });

        it('should have an empty params object by default', () => {
            const req = createExpressRequest(rawRequest);
            expect(req.params).to.deep.equal({});
        });

        it('should allow manually setting params (for testing routing logic)', () => {
            const req = createExpressRequest(rawRequest);
            req.params.id = '123';
            req.params.category = 'electronics';
            expect(req.params).to.deep.equal({ id: '123', category: 'electronics' });
        });

        it('should have a reference to the mock app object', () => {
            const mockApp = { name: 'MyExpressApp', version: '1.0.0' };
            const req = createExpressRequest(rawRequest, mockApp);
            expect(req.app).to.deep.equal(mockApp);
        });

        it('should default to an empty object for app if not provided', () => {
            const req = createExpressRequest(rawRequest);
            expect(req.app).to.deep.equal({});
        });

        it('should provide request time in nanoseconds', () => {
            const req = createExpressRequest(rawRequest);
            expect(req.requestTimeNanos).to.be.a('bigint');
            // It should be a positive value, and we can't assert an exact number
            // but it should be close to when the test started.
            expect(req.requestTimeNanos).to.be.above(BigInt(0));
        });

        it('should provide request time in milliseconds', () => {
            const req = createExpressRequest(rawRequest);
            expect(req.requestTimeMillis).to.be.a('number');
            // It should be a positive value
            expect(req.requestTimeMillis).to.be.above(0);
        });
    });

    // --- Methods Tests ---
    describe('Methods', () => {
        describe('req.get(header)', () => {
            it('should return the value of the specified header (case-insensitive)', () => {
                const req = createExpressRequest(rawRequest);
                expect(req.get('User-Agent')).to.equal('MochaTest/1.0');
                expect(req.get('user-agent')).to.equal('MochaTest/1.0'); // Case-insensitive
                expect(req.get('Content-Type')).to.equal('application/x-www-form-urlencoded');
            });

            it('should return undefined if header does not exist', () => {
                const req = createExpressRequest(rawRequest);
                expect(req.get('Non-Existent-Header')).to.be.undefined;
            });

            it('should return undefined if header name is null or undefined', () => {
                const req = createExpressRequest(rawRequest);
                expect(req.get(null)).to.be.undefined;
                expect(req.get(undefined)).to.be.undefined;
            });
        });

        describe('req.is(type)', () => {
            it('should return the content-type string if it matches a single type', () => {
                rawRequest.headers['Content-Type'] = 'application/json';
                const req = createExpressRequest(rawRequest);
                expect(req.is('json')).to.equal('application/json');
            });

            it('should return the content-type string if it matches one of the array types', () => {
                rawRequest.headers['Content-Type'] = 'image/jpeg';
                const req = createExpressRequest(rawRequest);
                expect(req.is(['html', 'json', 'image/jpeg'])).to.equal('image/jpeg');
            });

            it('should return false if content-type does not match', () => {
                rawRequest.headers['Content-Type'] = 'text/plain';
                const req = createExpressRequest(rawRequest);
                expect(req.is('json')).to.be.false;
            });

            it('should return false if no content-type header is present', () => {
                delete rawRequest.headers['Content-Type'];
                const req = createExpressRequest(rawRequest);
                expect(req.is('json')).to.be.false;
            });

            it('should work with full mime types', () => {
                rawRequest.headers['Content-Type'] = 'application/xml';
                const req = createExpressRequest(rawRequest);
                expect(req.is('application/xml')).to.equal('application/xml');
            });
        });

        describe('req.accepts(types)', () => {
            it('should return the best matching type from a single string', () => {
                rawRequest.headers.Accept = 'application/xml';
                const req = createExpressRequest(rawRequest);
                expect(req.accepts('application/xml')).to.equal('application/xml');
                expect(req.accepts('json')).to.be.false;
            });

            it('should return the best matching type from an array of types', () => {
                rawRequest.headers.Accept = 'application/json, text/html;q=0.9, application/xml;q=0.8';
                const req = createExpressRequest(rawRequest);
                expect(req.accepts(['xml', 'html', 'json'])).to.equal('json'); // JSON has highest quality implicitly
            });

            it('should respect quality values (q-factor)', () => {
                rawRequest.headers.Accept = 'text/html;q=0.9, application/json;q=0.8, application/xml;q=0.7';
                const req = createExpressRequest(rawRequest);
                expect(req.accepts(['xml', 'json', 'html'])).to.equal('html'); // html has highest q value
            });

            it('should return false if no types are accepted', () => {
                rawRequest.headers.Accept = 'text/plain';
                const req = createExpressRequest(rawRequest);
                expect(req.accepts(['json', 'xml'])).to.be.false;
            });

            it('should return undefined if no Accept header is present', () => {
                delete rawRequest.headers.Accept;
                const req = createExpressRequest(rawRequest);
                expect(req.accepts('json')).to.be.undefined;
            });
        });

        describe('req.range(size)', () => {
            const fileSize = 10000; // 10KB file

            it('should parse a single range correctly', () => {
                rawRequest.headers.Range = 'bytes=0-999';
                const req = createExpressRequest(rawRequest);
                const ranges = req.range(fileSize);
                expect(ranges).to.deep.equal([{ start: 0, end: 999 }]);
            });

            it('should parse multiple ranges correctly', () => {
                rawRequest.headers.Range = 'bytes=0-999, 2000-2999';
                const req = createExpressRequest(rawRequest);
                const ranges = req.range(fileSize);
                expect(ranges).to.deep.equal([{ start: 0, end: 999 }, { start: 2000, end: 2999 }]);
            });

            it('should parse suffix range correctly', () => {
                rawRequest.headers.Range = 'bytes=-500';
                const req = createExpressRequest(rawRequest);
                const ranges = req.range(fileSize);
                expect(ranges).to.deep.equal([{ start: 9500, end: 9999 }]);
            });

            it('should return -1 for malformed range header', () => {
                rawRequest.headers.Range = 'bytes=abc-def';
                const req = createExpressRequest(rawRequest);
                const ranges = req.range(fileSize);
                expect(ranges).to.equal(-1);
            });

            it('should return -2 for unsatisfiable range', () => {
                rawRequest.headers.Range = 'bytes=100000-100001'; // Range beyond file size
                const req = createExpressRequest(rawRequest);
                const ranges = req.range(fileSize);
                expect(ranges).to.equal(-2);
            });

            it('should return undefined if no Range header is present', () => {
                delete rawRequest.headers.Range;
                const req = createExpressRequest(rawRequest);
                expect(req.range(fileSize)).to.be.undefined;
            });
        });
    });
});


