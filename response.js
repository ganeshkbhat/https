/**
 * Converts a "normal" HTTP response object into an Express.js-like response object.
 * This mock object provides methods commonly found on an Express `res` object,
 * allowing you to test or simulate Express route handlers with pre-defined responses.
 *
 * @param {object} normalResponse - The "normal" HTTP response object to convert.
 * @param {number} normalResponse.statusCode - The HTTP status code (e.g., 200, 404).
 * @param {object} normalResponse.headers - An object containing HTTP headers (e.g., {'Content-Type': 'application/json'}).
 * @param {string|object} normalResponse.body - The response body (can be a string or a JSON object).
 * @returns {object} An object mimicking an Express.js `res` object.
 */
function createExpressResponse(normalResponse) {

  /**
   * Helper function to convert a JSON object into an XML string.
   * This is a simplified converter and might not handle all complex JSON structures
   * or desired XML attributes/namespaces.
   *
   * @param {string} tagName - The name of the current XML tag.
   * @param {*} data - The JSON data (object, array, or primitive).
   * @returns {string} The generated XML string.
   */
  const jsonToXml = (tagName, data) => {
    let xmlString = '';

    if (typeof data === 'object' && data !== null) {
      if (Array.isArray(data)) {
        // If it's an array, create multiple elements with the same tagName
        // For array items, we try to make the tag name singular (e.g., 'products' -> 'product')
        const singularTagName = tagName.endsWith('s') && tagName.length > 1 ? tagName.slice(0, -1) : 'item';
        data.forEach(item => {
          xmlString += `<${singularTagName}>${jsonToXml(singularTagName, item)}</${singularTagName}>`;
        });
      } else {
        // If it's an object, iterate over its properties
        xmlString += `<${tagName}>`;
        for (const key in data) {
          if (Object.prototype.hasOwnProperty.call(data, key)) {
            xmlString += jsonToXml(key, data[key]);
          }
        }
        xmlString += `</${tagName}>`;
      }
    } else {
      // If it's a primitive value, create a simple tag with the value
      xmlString += `<${tagName}>${data}</${tagName}>`;
    }
    return xmlString;
  };

  const expressResponse = {
    _statusCode: normalResponse.statusCode || 200, // Default to 200 if not provided
    _headers: normalResponse.headers || {},       // Default to empty object if not provided
    _body: normalResponse.body || '',             // Default to empty string if not provided
    _sent: false,                                 // Flag to track if a response has been sent

    /**
     * Sets the HTTP status code for the response.
     * @param {number} code - The HTTP status code.
     * @returns {object} The expressResponse object for chaining.
     */
    status: function (code) {
      this._statusCode = code;
      return this; // Allow method chaining
    },

    /**
     * Sends the HTTP response. Can be a string, Buffer, or an object/array.
     * If an object/array, it will be converted to JSON.
     * @param {*} data - The data to send as the response body.
     */
    send: function (data) {
      if (this._sent) {
        console.warn('Warning: Response already sent. Ignoring subsequent send() call.');
        return;
      }
      this._body = data;
      // If data is an object or array, and Content-Type is not already XML, default to JSON
      if (typeof data === 'object' && data !== null && !(this._headers['Content-Type'] && this._headers['Content-Type'].includes('xml'))) {
        this._headers['Content-Type'] = this._headers['Content-Type'] || 'application/json';
        this._body = JSON.stringify(data); // Stringify for consistency with actual HTTP responses
      } else if (!this._headers['Content-Type']) {
        this._headers['Content-Type'] = 'text/html'; // Default for non-object data if not already set
      }
      this._sent = true;
      console.log('--- Express-like Response Sent ---');
      console.log('Status:', this._statusCode);
      console.log('Headers:', this._headers);
      console.log('Body:', this._body);
      console.log('---------------------------------');
    },

    /**
     * Sends a JSON response. Sets the Content-Type header to application/json.
     * @param {object|array} obj - The JSON object or array to send.
     */
    json: function (obj) {
      this._headers['Content-Type'] = 'application/json';
      this.send(obj); // Reuse the send method
    },

    /**
     * Sends an XML response. Sets the Content-Type header to application/xml.
     * Accepts either an XML string or a JSON object to be converted to XML.
     *
     * @param {string|object} data - The XML string or JSON object to send.
     */
    xml: function (data) {
      let xmlContent = '';
      if (typeof data === 'string') {
        xmlContent = data;
      } else if (typeof data === 'object' && data !== null) {
        // Assuming the root element is 'root' if not specified
        xmlContent = `<?xml version="1.0" encoding="UTF-8"?>` + jsonToXml('root', data);
      } else {
        console.error('Error: xml() method expects a string or object argument.');
        return;
      }
      this._headers['Content-Type'] = 'application/xml'; // Or 'text/xml' depending on preference
      this.send(xmlContent); // Reuse the send method
    },

    /**
     * Sets the value of a response header.
     * @param {string} name - The name of the header.
     * @param {string} value - The value of the header.
     * @returns {object} The expressResponse object for chaining.
     */
    set: function (name, value) {
      this._headers[name] = value;
      return this;
    },

    /**
     * Gets the value of a response header.
     * @param {string} name - The name of the header.
     * @returns {string|undefined} The header value, or undefined if not set.
     */
    get: function (name) {
      return this._headers[name];
    },

    // Helper method to retrieve the final state of the mock response
    getMockResponse: function () {
      return {
        statusCode: this._statusCode,
        headers: this._headers,
        body: this._body,
        sent: this._sent
      };
    }
  };

  return expressResponse;
}

module.exports = createExpressResponse;

// // --- Example Usage ---

// // 1. Example using json() to send a JSON object
// console.log('--- Example: Using json() ---');
// const resForJson = createExpressResponse({});
// const dataToSendJson = {
//   status: 'success',
//   message: 'Data retrieved successfully',
//   items: [
//     { id: 1, name: 'Item A' },
//     { id: 2, name: 'Item B' }
//   ]
// };
// resForJson.status(200).json(dataToSendJson);
// console.log('Final Mock Response State (JSON):', resForJson.getMockResponse());

// console.log('\n');

// // 2. Example using xml() with a direct XML string
// console.log('--- Example: Using xml() with an XML string ---');
// const resForXmlString = createExpressResponse({});
// const xmlStringData = `<?xml version="1.0" encoding="UTF-8"?>
// <catalog>
//   <book id="bk101">
//     <author>Gambardella, Matthew</author>
//     <title>XML Developer's Guide</title>
//     <genre>Computer</genre>
//     <price>44.95</price>
//   </book>
// </catalog>`;
// resForXmlString.status(200).xml(xmlStringData);
// console.log('Final Mock Response State (XML from String):', resForXmlString.getMockResponse());

// console.log('\n');

// // 3. Example using xml() with a JSON object (demonstrates internal jsonToXml conversion)
// console.log('--- Example: Using xml() with a JSON object (triggers jsonToXml) ---');
// const resForXmlFromJson = createExpressResponse({});
// const jsonObjectToConvert = {
//   report: {
//     title: 'Monthly Sales',
//     date: '2025-05-30',
//     metrics: [
//       { name: 'Revenue', value: 150000 },
//       { name: 'UnitsSold', value: 5000 }
//     ],
//     summary: 'Overall sales were strong this month.'
//   }
// };
// resForXmlFromJson.status(200).xml(jsonObjectToConvert);
// console.log('Final Mock Response State (XML from JSON):', resForXmlFromJson.getMockResponse());

// console.log('\n');

// // 4. Example using send() for a plain text response
// console.log('--- Example: Using send() for plain text ---');
// const resForPlainText = createExpressResponse({});
// resForPlainText.status(200).send('This is a simple plain text response.');
// console.log('Final Mock Response State (Plain Text):', resForPlainText.getMockResponse());

// console.log('\n');

// // 5. Example demonstrating chaining methods
// console.log('--- Example: Chaining methods ---');
// const resChained = createExpressResponse({});
// resChained
//   .status(202)
//   .set('X-Request-ID', 'abc-123')
//   .json({ message: 'Accepted and processing' });
// console.log('Final Mock Response State (Chained):', resChained.getMockResponse());

// console.log('\n');

// // 6. Example showing that send/json/xml only works once
// console.log('--- Example: Multiple send calls (only first works) ---');
// const resOneTimeSend = createExpressResponse({});
// resOneTimeSend.send('First response');
// resOneTimeSend.json({ error: 'This should not be sent' }); // Will log a warning
// resOneTimeSend.xml('<error>This also should not be sent</error>'); // Will log a warning
// console.log('Final Mock Response State (One-time Send):', resOneTimeSend.getMockResponse());
