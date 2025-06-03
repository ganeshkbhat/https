// responseConverter.test.js

// Import necessary libraries for testing
const { expect } = require('chai');
const sinon = require('sinon');

// Assuming createExpressResponse is in a separate file or defined globally
// For demonstration, I'll include the function here as well.
// In a real project, you would typically do:
const createExpressResponse = require('../response'); // Adjust the path as necessary

// /**
//  * Converts a "normal" HTTP response object into an Express.js-like response object.
//  * This mock object provides methods commonly found on an Express `res` object,
//  * allowing you to test or simulate Express route handlers with pre-defined responses.
//  *
//  * @param {object} normalResponse - The "normal" HTTP response object to convert.
//  * @param {number} normalResponse.statusCode - The HTTP status code (e.g., 200, 404).
//  * @param {object} normalResponse.headers - An object containing HTTP headers (e.g., {'Content-Type': 'application/json'}).
//  * @param {string|object} normalResponse.body - The response body (can be a string or a JSON object).
//  * @returns {object} An object mimicking an Express.js `res` object.
//  */
// function createExpressResponse(normalResponse) {

//   /**
//    * Helper function to convert a JSON object into an XML string.
//    * This is a simplified converter and might not handle all complex JSON structures
//    * or desired XML attributes/namespaces.
//    *
//    * @param {string} tagName - The name of the current XML tag.
//    * @param {*} data - The JSON data (object, array, or primitive).
//    * @returns {string} The generated XML string.
//    */
//   const jsonToXml = (tagName, data) => {
//     let xmlString = '';

//     if (typeof data === 'object' && data !== null) {
//       if (Array.isArray(data)) {
//         // If it's an array, create multiple elements with the same tagName
//         // For array items, we try to make the tag name singular (e.g., 'products' -> 'product')
//         const singularTagName = tagName.endsWith('s') && tagName.length > 1 ? tagName.slice(0, -1) : 'item';
//         data.forEach(item => {
//           xmlString += `<${singularTagName}>${jsonToXml(singularTagName, item)}</${singularTagName}>`;
//         });
//       } else {
//         // If it's an object, iterate over its properties
//         xmlString += `<${tagName}>`;
//         for (const key in data) {
//           if (Object.prototype.hasOwnProperty.call(data, key)) {
//             xmlString += jsonToXml(key, data[key]);
//           }
//         }
//         xmlString += `</${tagName}>`;
//       }
//     } else {
//       // If it's a primitive value, create a simple tag with the value
//       xmlString += `<${tagName}>${data}</${tagName}>`;
//     }
//     return xmlString;
//   };

//   const expressResponse = {
//     _statusCode: normalResponse.statusCode || 200, // Default to 200 if not provided
//     _headers: normalResponse.headers || {},       // Default to empty object if not provided
//     _body: normalResponse.body || '',             // Default to empty string if not provided
//     _sent: false,                                 // Flag to track if a response has been sent

//     /**
//      * Sets the HTTP status code for the response.
//      * @param {number} code - The HTTP status code.
//      * @returns {object} The expressResponse object for chaining.
//      */
//     status: function(code) {
//       this._statusCode = code;
//       return this; // Allow method chaining
//     },

//     /**
//      * Sends the HTTP response. Can be a string, Buffer, or an object/array.
//      * If an object/array, it will be converted to JSON.
//      * @param {*} data - The data to send as the response body.
//      */
//     send: function(data) {
//       if (this._sent) {
//         console.warn('Warning: Response already sent. Ignoring subsequent send() call.');
//         return;
//       }
//       this._body = data;
//       // If data is an object or array, and Content-Type is not already XML, default to JSON
//       if (typeof data === 'object' && data !== null && !(this._headers['Content-Type'] && this._headers['Content-Type'].includes('xml'))) {
//         this._headers['Content-Type'] = this._headers['Content-Type'] || 'application/json';
//         this._body = JSON.stringify(data); // Stringify for consistency with actual HTTP responses
//       } else if (!this._headers['Content-Type']) {
//         this._headers['Content-Type'] = 'text/html'; // Default for non-object data if not already set
//       }
//       this._sent = true;
//       // console.log('--- Express-like Response Sent ---'); // Commented out for cleaner test output
//       // console.log('Status:', this._statusCode);
//       // console.log('Headers:', this._headers);
//       // console.log('Body:', this._body);
//       // console.log('---------------------------------');
//     },

//     /**
//      * Sends a JSON response. Sets the Content-Type header to application/json.
//      * @param {object|array} obj - The JSON object or array to send.
//      */
//     json: function(obj) {
//       this._headers['Content-Type'] = 'application/json';
//       this.send(obj); // Reuse the send method
//     },

//     /**
//      * Sends an XML response. Sets the Content-Type header to application/xml.
//      * Accepts either an XML string or a JSON object to be converted to XML.
//      *
//      * @param {string|object} data - The XML string or JSON object to send.
//      */
//     xml: function(data) {
//       let xmlContent = '';
//       if (typeof data === 'string') {
//         xmlContent = data;
//       } else if (typeof data === 'object' && data !== null) {
//         // Assuming the root element is 'root' if not specified
//         xmlContent = `<?xml version="1.0" encoding="UTF-8"?>` + jsonToXml('root', data);
//       } else {
//         console.error('Error: xml() method expects a string or object argument.');
//         return;
//       }
//       this._headers['Content-Type'] = 'application/xml'; // Or 'text/xml' depending on preference
//       this.send(xmlContent); // Reuse the send method
//     },

//     /**
//      * Sets the value of a response header.
//      * @param {string} name - The name of the header.
//      * @param {string} value - The value of the header.
//      * @returns {object} The expressResponse object for chaining.
//      */
//     set: function(name, value) {
//       this._headers[name] = value;
//       return this;
//     },

//     /**
//      * Gets the value of a response header.
//      * @param {string} name - The name of the header.
//      * @returns {string|undefined} The header value, or undefined if not set.
//      */
//     get: function(name) {
//       return this._headers[name];
//     },

//     // Helper method to retrieve the final state of the mock response
//     getMockResponse: function() {
//       return {
//         statusCode: this._statusCode,
//         headers: this._headers,
//         body: this._body,
//         sent: this._sent
//       };
//     }
//   };

//   return expressResponse;
// }


describe('createExpressResponse', () => {
  let res;
  let consoleWarnStub;
  let consoleErrorStub;

  beforeEach(() => {
    // Initialize a fresh response object before each test
    res = createExpressResponse({});
    // Stub console.warn and console.error to prevent test output pollution
    consoleWarnStub = sinon.stub(console, 'warn');
    consoleErrorStub = sinon.stub(console, 'error');
  });

  afterEach(() => {
    // Restore the original console methods after each test
    consoleWarnStub.restore();
    consoleErrorStub.restore();
  });

  it('should initialize with default status code 200 and empty headers/body', () => {
    const mockResponse = res.getMockResponse();
    expect(mockResponse.statusCode).to.equal(200);
    expect(mockResponse.headers).to.deep.equal({});
    expect(mockResponse.body).to.equal('');
    expect(mockResponse.sent).to.be.false;
  });

  it('should initialize with provided normal response properties', () => {
    const initialResponse = {
      statusCode: 404,
      headers: { 'X-Custom': 'Value' },
      body: 'Not Found'
    };
    const customRes = createExpressResponse(initialResponse);
    const mockResponse = customRes.getMockResponse();
    expect(mockResponse.statusCode).to.equal(404);
    expect(mockResponse.headers).to.deep.equal({ 'X-Custom': 'Value' });
    expect(mockResponse.body).to.equal('Not Found');
  });

  describe('status()', () => {
    it('should set the status code', () => {
      res.status(401);
      expect(res.getMockResponse().statusCode).to.equal(401);
    });

    it('should allow method chaining', () => {
      res.status(200).send('OK');
      expect(res.getMockResponse().statusCode).to.equal(200);
      expect(res.getMockResponse().body).to.equal('OK');
    });
  });

  describe('set() and get()', () => {
    it('should set a header', () => {
      res.set('Content-Type', 'application/json');
      expect(res.getMockResponse().headers['Content-Type']).to.equal('application/json');
    });

    it('should get a header', () => {
      res.set('X-Test', '123');
      expect(res.get('X-Test')).to.equal('123');
    });

    it('should return undefined for a non-existent header', () => {
      expect(res.get('Non-Existent-Header')).to.be.undefined;
    });

    it('should allow method chaining for set()', () => {
      res.set('Header1', 'Value1').set('Header2', 'Value2');
      expect(res.getMockResponse().headers).to.deep.include({
        Header1: 'Value1',
        Header2: 'Value2'
      });
    });
  });

  describe('send()', () => {
    it('should send a plain text response and set Content-Type to text/html by default', () => {
      const text = 'Hello World';
      res.send(text);
      const mockResponse = res.getMockResponse();
      expect(mockResponse.body).to.equal(text);
      expect(mockResponse.headers['Content-Type']).to.equal('text/html');
      expect(mockResponse.sent).to.be.true;
    });

    it('should send a JSON object and set Content-Type to application/json', () => {
      const data = { message: 'success', id: 1 };
      res.send(data);
      const mockResponse = res.getMockResponse();
      expect(mockResponse.body).to.equal(JSON.stringify(data));
      expect(mockResponse.headers['Content-Type']).to.equal('application/json');
      expect(mockResponse.sent).to.be.true;
    });

    it('should not overwrite Content-Type if already set before send()', () => {
      res.set('Content-Type', 'text/plain');
      res.send('Some text');
      expect(res.getMockResponse().headers['Content-Type']).to.equal('text/plain');
    });

    it('should not send response if already sent', () => {
      res.send('First send');
      res.send('Second send'); // This should be ignored
      expect(res.getMockResponse().body).to.equal('First send');
      expect(consoleWarnStub.calledOnce).to.be.true;
      expect(consoleWarnStub.calledWith('Warning: Response already sent. Ignoring subsequent send() call.')).to.be.true;
    });
  });

  describe('json()', () => {
    it('should send a JSON response and set Content-Type to application/json', () => {
      const data = { user: 'test', status: 'active' };
      res.json(data);
      const mockResponse = res.getMockResponse();
      expect(mockResponse.body).to.equal(JSON.stringify(data));
      expect(mockResponse.headers['Content-Type']).to.equal('application/json');
      expect(mockResponse.sent).to.be.true;
    });

    it('should not send response if already sent via json()', () => {
      res.json({ a: 1 });
      res.send('Should not send');
      expect(res.getMockResponse().body).to.equal(JSON.stringify({ a: 1 }));
      expect(consoleWarnStub.calledOnce).to.be.true;
    });
  });

  describe('xml()', () => {
    it('should send an XML string response and set Content-Type to application/xml', () => {
      const xmlString = '<data><item>1</item></data>';
      res.xml(xmlString);
      const mockResponse = res.getMockResponse();
      expect(mockResponse.body).to.equal(xmlString);
      expect(mockResponse.headers['Content-Type']).to.equal('application/xml');
      expect(mockResponse.sent).to.be.true;
    });

    it('should convert a JSON object to XML and send it with application/xml Content-Type', () => {
      const jsonData = {
        user: {
          id: 123,
          name: 'John Doe',
          email: 'john@example.com',
          roles: ['admin', 'user']
        }
      };
      res.xml(jsonData);
      const mockResponse = res.getMockResponse();
      expect(mockResponse.headers['Content-Type']).to.equal('application/xml');
      expect(mockResponse.sent).to.be.true;

      // Basic check for XML structure. Full XML parsing might be overkill for a mock.
      expect(mockResponse.body).to.include('<?xml version="1.0" encoding="UTF-8"?>');
      expect(mockResponse.body).to.include('<root>');
      expect(mockResponse.body).to.include('<user>');
      expect(mockResponse.body).to.include('<id>123</id>');
      expect(mockResponse.body).to.include('<name>John Doe</name>');
      expect(mockResponse.body).to.include('<email>john@example.com</email>');
      expect(mockResponse.body).to.include('<roles>');
      expect(mockResponse.body).to.include('<role>admin</role>'); // Singularized 'roles' to 'role'
      expect(mockResponse.body).to.include('<role>user</role>');
    });

    it('should log an error if xml() is called with an invalid type', () => {
      res.xml(123); // Invalid type
      expect(consoleErrorStub.calledOnce).to.be.true;
      expect(consoleErrorStub.calledWith('Error: xml() method expects a string or object argument.')).to.be.true;
      expect(res.getMockResponse().sent).to.be.false; // Should not send
    });

    it('should not send response if already sent via xml()', () => {
      res.xml('<test/>');
      res.send('Should not send');
      expect(res.getMockResponse().body).to.equal('<test/>');
      expect(consoleWarnStub.calledOnce).to.be.true;
    });
  });

  describe('getMockResponse()', () => {
    it('should return the current internal state of the response', () => {
      res.status(201).set('Auth', 'Bearer 123').json({ data: 'new' });
      const mockResponse = res.getMockResponse();
      expect(mockResponse.statusCode).to.equal(201);
      expect(mockResponse.headers).to.deep.include({ 'Auth': 'Bearer 123', 'Content-Type': 'application/json' });
      expect(mockResponse.body).to.equal(JSON.stringify({ data: 'new' }));
      expect(mockResponse.sent).to.be.true;
    });
  });
});
