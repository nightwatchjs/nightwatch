const assert = require('assert');

module.exports = class {
  async command() {
    const element = await this.api.findElement('#signupSection');
    const children = await this.api.elementIdElements(element.getId(), 'css selector', '#helpBtn');
    assert.ok(Array.isArray(children));

    const elementKey = 'element-6066-11e4-a52e-4f735466cecf';
    const descendants = await this.api.elementIdElements(children[0][elementKey], 'css selector', 'span');
    assert.ok(Array.isArray(descendants), 'The second call should return element results');
    assert.strictEqual(descendants[0][elementKey], 'nested');
  }
};
