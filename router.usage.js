// server.js

const http = require('http');
const { Router } = require('./index'); // Adjust path if your router.js is elsewhere

// ----------------------------------------------------
// 1. Create a Router Instance
// ----------------------------------------------------
const app = Router();

// ----------------------------------------------------
// 2. Define Middleware Functions
// ----------------------------------------------------

const requestLogger = (req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    req.requestStartTime = Date.now();
    next();
};

const authChecker = (req, res, next) => {
    if (req.headers['x-auth-token'] === 'my-secret-token') {
        req.user = { id: 101, username: 'authorized_user' };
        next();
    } else {
        res.send(401, { message: 'Unauthorized: Missing or invalid token' });
    }
};

// Middleware to parse JSON body for POST/PUT/PATCH requests
const jsonBodyParser = (req, res, next) => {
    console.log('jsonBodyParser: checking method', req.method);
    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
        let body = '';
        req.on('data', chunk => {
            body += chunk.toString();
            console.log('jsonBodyParser: received data chunk');
        });
        req.on('end', () => {
            console.log('jsonBodyParser: req.on("end") fired. Body:', body.length, 'bytes');
            try {
                req.body = body ? JSON.parse(body) : {};
                console.log('jsonBodyParser: Parsed body, calling next()');
                next();
            } catch (e) {
                console.error('jsonBodyParser: Error parsing JSON body:', e.message);
                // If an error occurs, ensure a response is sent
                if (!res._responseSent) { // Prevent sending multiple responses
                    res.send(400, { message: `Bad Request: Invalid JSON body. Error: ${e.message}` });
                }
            }
        });
        // Important: Add an error listener for the request stream
        req.on('error', (err) => {
            console.error('jsonBodyParser: Request stream error:', err.message);
            if (!res._responseSent) {
                res.send(500, { message: `Internal Server Error: Request stream failed. Error: ${err.message}` });
            }
        });
    } else {
        console.log('jsonBodyParser: Method not POST/PUT/PATCH, calling next() immediately.');
        next(); // For GET and other methods, proceed immediately
    }
};

// ----------------------------------------------------
// 3. Define Route Handlers
// ----------------------------------------------------

app.GET('/', requestLogger, (req, res) => {
    console.log('Handler: /');
    res.send(200, 'Welcome to the Home Page!');
});

app.GET('/about', requestLogger, (req, res) => {
    console.log('Handler: /about');
    res.send(200, 'This is the About Us page.');
});

app.GET('/users/:id(\\d+)', requestLogger, (req, res) => {
    console.log('Handler: /users/:id');
    const userId = req.params.id;
    res.send(200, `Fetching details for user ID: ${userId}.`);
});

app.GET('/api/data/*', requestLogger, (req, res) => {
    console.log('Handler: /api/data/*');
    const wildcardPath = req.params.wildcard;
    res.send(200, `You requested API data for path: ${wildcardPath}`);
});

app.POST('/submit', requestLogger, jsonBodyParser, (req, res) => {
    console.log('Handler: /submit. Received POST data:', req.body);
    res.send(201, { message: 'Data received successfully!', yourData: req.body });
});

app.GET('/dashboard', requestLogger, authChecker, (req, res) => {
    console.log('Handler: /dashboard. User:', req.user);
    res.send(200, { message: `Welcome to your dashboard, ${req.user.username}!`, user: req.user });
});

app.GET('/old-path', requestLogger, (req, res) => {
    console.log('Handler: /old-path. Simulating redirect.');
    // Proper HTTP redirect using native Node.js res:
    nodeRes.writeHead(301, { 'Location': '/new-path' });
    nodeRes.end();
    // Your router's res.send is not designed for native HTTP redirects
    // so we're using nodeRes directly here.
    // Ensure the `nodeRes` is accessible in this scope for the redirect.
    // For simplicity, we'll keep the `res.send` in `server.js`'s `http.createServer`
    // callback to map directly to `nodeRes`.
});


// ----------------------------------------------------
// 4. Create the Node.js HTTP Server
// ----------------------------------------------------

const server = http.createServer((nodeReq, nodeRes) => {
    console.log(`Server received raw request: ${nodeReq.method} ${nodeReq.url}`);

    const reqForRouter = {
        method: nodeReq.method,
        path: nodeReq.url.split('?')[0], // Extract path, ignore query params for routing
        query: {}, // You might want to parse query params here for reqForRouter.query
        headers: nodeReq.headers,
        on: nodeReq.on, // Pass through event emitters for 'data', 'end', 'error'
        destroy: nodeReq.destroy // Pass through for error handling
    };

    // Parse query parameters if needed
    const queryString = nodeReq.url.split('?')[1];
    if (queryString) {
        const urlParams = new URLSearchParams(queryString);
        for (const [key, value] of urlParams.entries()) {
            reqForRouter.query[key] = value;
        }
    }

    const resForRouter = {};
    resForRouter._responseSent = false; // Internal flag for the router

    resForRouter.send = (status, body) => {
        if (resForRouter._responseSent) {
            console.warn(`Attempted to send response twice for ${reqForRouter.method} ${reqForRouter.path}`);
            return;
        }
        resForRouter._responseSent = true;
        console.log(`resForRouter.send called: Status=${status}, Body type=${typeof body}`);

        let responseBody;
        let contentType = 'text/plain';

        if (typeof body === 'object' && body !== null) {
            responseBody = JSON.stringify(body);
            contentType = 'application/json';
        } else if (typeof body === 'number' || typeof body === 'boolean') {
             responseBody = String(body);
        }
        else {
            responseBody = String(body);
        }

        try {
            nodeRes.writeHead(status, {
                'Content-Type': contentType,
                'Content-Length': Buffer.byteLength(responseBody)
            });
            nodeRes.end(responseBody);
            console.log('Node.js native response sent.');
        } catch (e) {
            console.error('Error sending native Node.js response:', e.message);
            // Fallback for errors during native response sending
            if (!nodeRes.headersSent) {
                nodeRes.writeHead(500, { 'Content-Type': 'text/plain' });
            }
            nodeRes.end('Internal Server Error (response sending failed)');
        }
    };

    let r = app.handle(nodeReq.method, reqForRouter.path, reqForRouter, resForRouter);
    // ----------------------------------------------------
    // 5. Pass to the Router to Handle
    // ----------------------------------------------------
    nodeRes.send(r.status, r.body);

    // If for some reason the router doesn't call res.send (e.g., no matching route, or unhandled error)
    // this fallback will catch it. However, the router's 404 should ideally handle it.
    // This is primarily for debugging or truly unexpected hangs.
    if (!resForRouter._responseSent && !nodeRes.headersSent) {
        // This means the router did not resolve the request with a response
        // in its synchronous path. This might happen if an async middleware
        // does not call next() or res.send() and doesn't explicitly handle errors.
        console.warn(`No response sent by router for ${nodeReq.method} ${nodeReq.url}. Defaulting to 500.`);
        resForRouter.send(500, { message: 'Internal Server Error: No handler responded.' });
    }
});

// ----------------------------------------------------
// 6. Start the Server
// ----------------------------------------------------
const PORT = 3000;
server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}/`);
    console.log('\n--- Test Routes ---');
    console.log('GET /                      (Welcome page)');
    console.log('GET /about                 (About page)');
    console.log('GET /users/123             (User ID 123)');
    console.log('GET /users/abc             (404 - ID must be digits)');
    console.log('GET /api/data/some/path/info (Wildcard)');
    console.log('POST /submit               (Requires JSON body)');
    console.log('  curl -X POST -H "Content-Type: application/json" -d \'{"item": "laptop", "qty": 1}\' http://localhost:3000/submit');
    console.log('GET /dashboard             (Protected route)');
    console.log('  curl http://localhost:3000/dashboard');
    console.log('  curl -H "x-auth-token: my-secret-token" http://localhost:3000/dashboard');
    console.log('GET /old-path              (Simulated redirect)');
    console.log('GET /non-existent          (404 - Not Found)');
});

