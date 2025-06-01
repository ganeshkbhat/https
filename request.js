const url = require('url');
const accepts = require('accepts'); // A common library Express uses for req.accepts
const rangeParser = require('range-parser'); // A common library Express uses for req.range

/**
 * Creates a mock Express.js-like request object from a raw HTTP request-like structure.
 * This is primarily for testing or scenarios where you need to simulate an Express request.
 * It will not have the full functionality of a real Express request object
 * (e.g., streaming capabilities, full middleware interaction).
 *
 * @param {object} rawHttpRequest - An object representing a raw HTTP request.
 * Expected properties:
 * - method (string): HTTP method (e.g., 'GET', 'POST')
 * - url (string): The request URL (e.g., '/api/users?name=John')
 * - headers (object): Key-value pairs of HTTP headers (case-insensitive keys are handled internally)
 * - body (any, optional): The request body (assumed to be already parsed for this mock)
 * - ip (string, optional): The client's IP address. Defaults to '127.0.0.1'.
 * - protocol (string, optional): The request protocol. Defaults to 'http'.
 * @param {object} [mockApp={}] - An optional mock Express app object reference.
 * @returns {object} A mock Express.js-like request object.
 */
function createExpressRequest(rawHttpRequest, mockApp = {}) {
    // Start time for request duration calculation
    const startTimeNanos = process.hrtime.bigint();

    // Normalize headers to lowercase for easier lookup
    const normalizedHeaders = Object.keys(rawHttpRequest.headers || {}).reduce((acc, key) => {
        acc[key.toLowerCase()] = rawHttpRequest.headers[key];
        return acc;
    }, {});

    // Parse URL to get path, query, etc.
    const parsedUrl = url.parse(rawHttpRequest.url, true);

    const mockRequest = {
        // --- Properties ---
        params: {}, // Populated by routing middleware in a real Express app
        query: parsedUrl.query || {},
        body: rawHttpRequest.body, // Assumed to be pre-parsed for this mock
        headers: normalizedHeaders, // Store normalized headers internally, expose via req.get()
        method: rawHttpRequest.method ? rawHttpRequest.method.toUpperCase() : 'GET',
        path: parsedUrl.pathname,
        hostname: normalizedHeaders.host ? normalizedHeaders.host.split(':')[0] : 'localhost',
        ip: rawHttpRequest.ip || '127.0.0.1', // Mock IP, can be overridden
        protocol: rawHttpRequest.protocol || 'http', // Mock protocol, can be overridden
        secure: (rawHttpRequest.protocol === 'https' || (rawHttpRequest.protocol === undefined && normalizedHeaders['x-forwarded-proto'] === 'https')),
        originalUrl: rawHttpRequest.url,
        app: mockApp, // Reference to a mock Express application instance

        // --- Custom Properties for Request Time ---
        _startTimeNanos: startTimeNanos,
        get requestTimeNanos() {
            return this._startTimeNanos;
        },
        get requestTimeMillis() {
            return Number(this._startTimeNanos / BigInt(1000000));
        },

        // --- Methods ---
        /**
         * Returns the value of the specified HTTP header. Case-insensitive.
         * @param {string} headerName - The name of the header.
         * @returns {string|undefined} The header value or undefined if not found.
         */
        get: function(headerName) {
            if (!headerName) return undefined;
            return this.headers[headerName.toLowerCase()];
        },

        /**
         * Checks if the request's Content-Type header matches the given type(s).
         * @param {string|string[]} types - One or more content types to check against.
         * @returns {string|false} The matching type if found, otherwise false.
         */
        is: function(types) {
            const contentType = this.get('content-type');
            if (!contentType) return false;

            // Simplified check: if any type in array is included, or single type is included
            if (Array.isArray(types)) {
                return types.some(type => contentType.includes(type)) ? contentType : false;
            } else {
                return contentType.includes(types) ? contentType : false;
            }
        },

        /**
         * Checks if the request accepts any of the given content types.
         * Uses the 'accepts' library to mimic Express's behavior.
         * @param {string|string[]} types - One or more content types to check.
         * @returns {string|false|undefined} The best matching type, false if none match,
         * or undefined if no Accept header is present.
         */
        accepts: function(types) {
            // 'accepts' library expects the raw 'req' object, we simulate it
            const acceptor = accepts({ headers: { 'accept': this.get('accept') } });
            return acceptor.type(types);
        },

        /**
         * Parses the 'Range' header field out of the request and returns an array of ranges.
         * Uses the 'range-parser' library to mimic Express's behavior.
         * @param {number} size - The total size of the resource that ranges apply to.
         * @param {object} [options] - Options for the range parser.
         * @returns {Array|number} An array of ranges, or -1 if the header is malformed,
         * or -2 if the ranges are not satisfiable.
         */
        range: function(size, options) {
            const rangeHeader = this.get('range');
            if (!rangeHeader) return undefined;
            return rangeParser(size, rangeHeader, options);
        }
    };

    // Return the mock request object
    return mockRequest;
}

module.exports = createExpressRequest;

// // --- Example Usage ---

// // 1. GET request with query parameters and headers
// const getRequest = {
//     method: 'GET',
//     url: '/api/products/123?category=electronics&sort=price&limit=10',
//     headers: {
//         'Host': 'www.example.com',
//         'User-Agent': 'MockBrowser/1.0',
//         'Accept': 'application/json, text/html;q=0.9',
//         'Referer': 'http://www.google.com',
//         'If-None-Match': '"xyz123"'
//     },
//     ip: '192.168.1.5'
// };

// const mockGetReq = createExpressRequest(getRequest);

// console.log('--- Mock GET Request ---');
// console.log('Method:', mockGetReq.method); // GET
// console.log('Path:', mockGetReq.path);     // /api/products/123
// console.log('Original URL:', mockGetReq.originalUrl); // /api/products/123?category=electronics&sort=price&limit=10
// console.log('Hostname:', mockGetReq.hostname); // www.example.com
// console.log('IP:', mockGetReq.ip);         // 192.168.1.5
// console.log('Protocol:', mockGetReq.protocol); // http
// console.log('Secure:', mockGetReq.secure); // false
// console.log('Query:', mockGetReq.query);   // { category: 'electronics', sort: 'price', limit: '10' }
// console.log('Query "category":', mockGetReq.query.category); // electronics
// console.log('Headers (internal normalized):', mockGetReq.headers);
// console.log('User-Agent Header:', mockGetReq.get('User-Agent')); // MockBrowser/1.0
// console.log('Referer Header (case-insensitive):', mockGetReq.get('referer')); // http://www.google.com
// console.log('Accepts JSON:', mockGetReq.accepts('json')); // application/json
// console.log('Accepts text/plain:', mockGetReq.accepts('text/plain')); // false
// console.log('Request Time (ms):', mockGetReq.requestTimeMillis);
// console.log('Request Time (ns):', mockGetReq.requestTimeNanos);

// // Manually set params (as a router would in a real Express app)
// mockGetReq.params.id = '123';
// console.log('Params:', mockGetReq.params); // { id: '123' }
// console.log('--------------------------\n');

// // 2. POST request with JSON body and HTTPS
// const postRequest = {
//     method: 'POST',
//     url: '/data/submit',
//     headers: {
//         'Content-Type': 'application/json; charset=utf-8',
//         'Accept': 'application/xml',
//         'Host': 'secure.api.com'
//     },
//     body: {
//         name: 'Alice',
//         age: 30,
//         email: 'alice@example.com'
//     },
//     protocol: 'https' // Explicitly set protocol for secure flag
// };

// const mockPostReq = createExpressRequest(postRequest);

// console.log('--- Mock POST Request ---');
// console.log('Method:', mockPostReq.method); // POST
// console.log('Path:', mockPostReq.path);     // /data/submit
// console.log('Protocol:', mockPostReq.protocol); // https
// console.log('Secure:', mockPostReq.secure); // true
// console.log('Body:', mockPostReq.body);     // { name: 'Alice', age: 30, email: 'alice@example.com' }
// console.log('Content-Type Header:', mockPostReq.get('Content-Type')); // application/json; charset=utf-8
// console.log('Is JSON Request:', mockPostReq.is('json')); // application/json; charset=utf-8
// console.log('Is text/plain Request:', mockPostReq.is('text/plain')); // false
// console.log('Accepts XML:', mockPostReq.accepts('xml')); // application/xml
// console.log('--------------------------\n');

// // 3. Request with Range header
// const rangeRequest = {
//     method: 'GET',
//     url: '/video/clip.mp4',
//     headers: {
//         'Host': 'cdn.example.com',
//         'Range': 'bytes=0-999, 2000-2999'
//     }
// };

// const mockRangeReq = createExpressRequest(rangeRequest);
// console.log('--- Mock Range Request ---');
// console.log('Range Header:', mockRangeReq.get('Range')); // bytes=0-999, 2000-2999
// const fileSize = 5000; // Example file size
// const ranges = mockRangeReq.range(fileSize);
// console.log('Parsed Ranges:', ranges);
// // Expected: [ { start: 0, end: 999 }, { start: 2000, end: 2999 } ]
// console.log('--------------------------\n');

// // 4. Request with X-Forwarded-Proto for secure check (common in load balancers)
// const forwardedHttpsRequest = {
//     method: 'GET',
//     url: '/secure/data',
//     headers: {
//         'Host': 'loadbalancer.example.com',
//         'X-Forwarded-Proto': 'https'
//     }
// };

// const mockForwardedReq = createExpressRequest(forwardedHttpsRequest);
// console.log('--- Mock X-Forwarded-Proto Request ---');
// console.log('Protocol:', mockForwardedReq.protocol); // http (since rawHttpRequest.protocol was not explicitly set)
// console.log('Secure:', mockForwardedReq.secure); // true (because X-Forwarded-Proto is 'https')
// console.log('--------------------------\n');

