const path = require('path');
const fs = require('fs');
const assert = require('assert');
const common = require('../../common.js');
const MockServer = require('../../lib/mockserver.js');
const CommandGlobals = require('../../lib/globals/commands.js');
const {settings} = common;
const {runTests} = common.require('index.js');
const {readFilePromise, readDirPromise} = require('../../lib/utils.js');
const {mkpath} = common.require('utils');
const rimraf = require('rimraf');
const junit = common.require('reporter/reporters/junit.js');

describe('testRunnerJUnitOutput', function() {

  before(function(done) {
    this.server = MockServer.init();
    this.server.on('listening', () => {
      done();
    });
  });

  after(function(done) {
    CommandGlobals.afterEach.call(this, function() {
      done();
    });
  });

  beforeEach(function(done) {
    mkpath('output', function(err) {
      if (err) {
        return done(err);
      }
      done();
    });
  });

  afterEach(function(done) {
    rimraf('output', done);
  });

  it('keeps separate JUnit results when browser prefixes match', async function() {
    function suite(testEnv, reportPrefix) {
      return {
        reportPrefix,
        name: 'Checkout',
        completed: {[testEnv]: {assertions: []}},
        completedSections: {}
      };
    }

    const modulesWithEnv = {
      'qa/us': {checkout: suite('QA slash', 'CHROME__')},
      'qa:us': {checkout: suite('QA colon', 'CHROME__')},
      prod: {checkout: suite('Production', 'FIREFOX__')}
    };
    await new Promise((resolve, reject) => {
      junit.write({modulesWithEnv, errmessages: []}, {output_folder: 'output'}, err => err ? reject(err) : resolve());
    });

    const files = await readDirPromise('output');
    assert.strictEqual(files.length, 3);
    assert.ok(files.includes('FIREFOX__checkout.xml'));
    const reports = await Promise.all(files.map(file => readFilePromise(path.join('output', file))));
    for (const name of ['QA slash', 'QA colon', 'Production']) {
      assert.ok(reports.some(report => report.toString().includes(`<testcase name="${name}"`)));
    }
  });

  it('test run screenshots with jUnit output and test failures', function () {

    const testsPath = [
      path.join(__dirname, '../../sampletests/withfailures')
    ];

    MockServer.addMock({
      url: '/wd/hub/session/1352110219202/screenshot',
      method: 'GET',
      response: JSON.stringify({
        sessionId: '1352110219202',
        status: 0,
        value: 'screendata'
      })
    }, true);


    return runTests(testsPath, settings({
      output_folder: 'output',
      reporter: 'junit',
      globals: {
        waitForConditionPollInterval: 20,
        waitForConditionTimeout: 50,
        retryAssertionTimeout: 50,
        reporter: function () {
        }
      },
      screenshots: {
        enabled: true,
        on_failure: true,
        on_error: true,
        path: ''
      }
    }))
      .then(_ => {
        return readFilePromise(`output${path.sep}FIREFOX_TEST_firefox__sample.xml`);
      })
      .then(data => {
        const content = data.toString();
        assert.ok(content.indexOf('<system-out>[[ATTACHMENT|') > 0);
      });
  });

  it('testRun with jUnit output and errors', function () {
    const testsPath = [
      path.join(__dirname, '../../sampletests/witherrors')
    ];

    return runTests(testsPath, settings({
      output_folder: 'output',
      globals: {
        waitForConditionPollInterval: 20,
        waitForConditionTimeout: 50,
        retryAssertionTimeout: 50,
        reporter(results) {
          assert.strictEqual(results.assertions, 0);
          assert.strictEqual(results.errmessages.length, 1);
          assert.strictEqual(results.failed, 0);
          assert.strictEqual(results.errors, 1);
          assert.ok(results.lastError instanceof Error);
          assert.ok(results.lastError.message.startsWith('Error in test script'));
          assert.strictEqual(typeof results.modules.sampleWithError, 'object');
          assert.strictEqual(results.modules.sampleWithError.assertionsCount, 0);
          assert.strictEqual(results.modules.sampleWithError.errors, 1);
          assert.strictEqual(results.modules.sampleWithError.failedCount, 0);
          assert.strictEqual(results.modules.sampleWithError.testsCount, 1);
        }
      },
      screenshots: {
        enabled: false
      }
    }))
      .then(_ => {
        return readFilePromise('output/FIREFOX_TEST_firefox__sampleWithError.xml');
      })
      .then(data => {
        const content = data.toString();
        assert.ok(content.includes('<error message="Error in test script" type="error">'), 'Report should contain error message');
        assert.ok(content.includes('sampleWithError.js'), 'Report should contain stackTrace');
        assert.ok(content.includes('<system-err>'), 'Report should also contain <system-err>');
      });
  });

  it('testRun with jUnit output and failures in before hook', function () {
    const testsPath = [
      path.join(__dirname, '../../asynchookstests/sampleWithAssertionFailedInBefore.js')
    ];

    return runTests(testsPath, settings({
      output_folder: 'output',
      globals: {
        waitForConditionPollInterval: 20,
        waitForConditionTimeout: 50,
        retryAssertionTimeout: 50,
        reporter(results) {
          assert.strictEqual(results.assertions, 1);
          assert.strictEqual(results.errmessages.length, 1);
          assert.strictEqual(results.failed, 1);
          assert.ok(results.lastError instanceof Error);
          assert.ok(results.lastError.message.startsWith('Failed [equal]: (0 == 1)'), results.lastError.message);
          assert.strictEqual(typeof results.modules.sampleWithAssertionFailedInBefore, 'object');
          assert.strictEqual(results.modules.sampleWithAssertionFailedInBefore.assertionsCount, 1);
          assert.strictEqual(results.modules.sampleWithAssertionFailedInBefore.errmessages.length, 1);
          assert.strictEqual(results.modules.sampleWithAssertionFailedInBefore.failedCount, 1);
          assert.strictEqual(results.modules.sampleWithAssertionFailedInBefore.skippedAtRuntime.length, 0);
          assert.strictEqual(results.modules.sampleWithAssertionFailedInBefore.skipped.length, 0);
          assert.strictEqual(results.modules.sampleWithAssertionFailedInBefore.completed['demo test async'].assertions.length, 0);
        }
      },
      screenshots: {
        enabled: false
      }
    }))
      .then(_ => {
        return readFilePromise('output/FIREFOX_TEST_firefox__sampleWithAssertionFailedInBefore.xml');
      })
      .then(data => {
        const content = data.toString();
        assert.ok(content.includes('<system-err>'));
        assert.ok(content.indexOf('Failed [equal]: (0 == 1) - expected &#34;1&#34; but got: &#34;0&#34;') > 0, 'Report should contain failure');
        assert.ok(content.indexOf('sampleWithAssertionFailedInBefore.js') > -1, 'Report should contain stack trace');
      });
  });

  it('testRun with jUnit output and errors in after hook', function () {
    const testsPath = [
      path.join(__dirname, '../../asynchookstests/sampleWithAssertionFailedInAfter.js')
    ];

    return runTests(testsPath, settings({
      output_folder: 'output',
      globals: {
        waitForConditionPollInterval: 20,
        waitForConditionTimeout: 50,
        retryAssertionTimeout: 50,
        reporter: function (results) {
          assert.strictEqual(results.assertions, 1);
          assert.strictEqual(results.errmessages.length, 1);
          assert.strictEqual(results.failed, 1);
          assert.ok(results.lastError instanceof Error);
          assert.ok(results.lastError.message.startsWith('Failed [equal]: (0 == 1)'), results.lastError.message);
          assert.strictEqual(typeof results.modules.sampleWithAssertionFailedInAfter, 'object');
          assert.strictEqual(results.modules.sampleWithAssertionFailedInAfter.assertionsCount, 1);
          assert.strictEqual(results.modules.sampleWithAssertionFailedInAfter.errmessages.length, 1);
          assert.strictEqual(results.modules.sampleWithAssertionFailedInAfter.failedCount, 1);
          assert.strictEqual(results.modules.sampleWithAssertionFailedInAfter.skippedAtRuntime.length, 0);
          assert.strictEqual(results.modules.sampleWithAssertionFailedInAfter.skipped.length, 0);
          assert.strictEqual(results.modules.sampleWithAssertionFailedInAfter.completed.demoTestAsyncOne.assertions.length, 0);
        }
      },
      screenshots: {
        enabled: false
      }
    }))
      .then(_ => {
        return readFilePromise('output/FIREFOX_TEST_firefox__sampleWithAssertionFailedInAfter.xml');
      })
      .then(data => {
        const content = data.toString();
        assert.ok(content.includes('<system-err>'), 'Report should contain <system-err>');
        assert.ok(content.includes('Failed [equal]: (0 == 1) - expected &#34;1&#34; but got: &#34;0&#34;'), 'Report should contain Failed [equal]: (0 == 1)');
        assert.ok(content.indexOf('sampleWithAssertionFailedInAfter.js') > -1, 'Report should contain stack trace');
      });
  });

  it('testRun with jUnit output and failures in testcase and after hook', function () {
    const testsPath = [
      path.join(__dirname, '../../asynchookstests/sampleWithFailureInTestcaseAndAfter.js')
    ];

    return runTests(testsPath, settings({
      output_folder: 'output',
      globals: {
        waitForConditionPollInterval: 20,
        waitForConditionTimeout: 50,
        retryAssertionTimeout: 50,
        reporter: function (results) {
          assert.strictEqual(results.assertions, 2);
          assert.strictEqual(results.errmessages.length, 1);
          assert.strictEqual(results.failed, 2);
          assert.ok(results.lastError instanceof Error);
          assert.ok(results.lastError.message.startsWith('Failed [strictEqual]:'), results.lastError.message);
          assert.strictEqual(typeof results.modules.sampleWithFailureInTestcaseAndAfter, 'object');
          assert.strictEqual(results.modules.sampleWithFailureInTestcaseAndAfter.assertionsCount, 2);
          assert.strictEqual(results.modules.sampleWithFailureInTestcaseAndAfter.errmessages.length, 1);
          assert.strictEqual(results.modules.sampleWithFailureInTestcaseAndAfter.failedCount, 2);
          assert.strictEqual(results.modules.sampleWithFailureInTestcaseAndAfter.skippedAtRuntime.length, 0);
          assert.strictEqual(results.modules.sampleWithFailureInTestcaseAndAfter.skipped.length, 0);
          assert.strictEqual(results.modules.sampleWithFailureInTestcaseAndAfter.completed['demo test async'].assertions.length, 1);
        }
      },
      screenshots: {
        enabled: false
      }
    }))
      .then(_ => {
        return readFilePromise('output/FIREFOX_TEST_firefox__sampleWithFailureInTestcaseAndAfter.xml');
      })
      .then(data => {
        const content = data.toString();
        assert.ok(content.includes('<system-err>'), 'Report should contain <system-err>');
        assert.ok(content.includes('<failure message="Failed [equal]: (0 == 1) - expected &#34;1&#34; but got: &#34;0&#34;'), 'Report should contain Failed [equal]: (0 == 1)');
        assert.ok(content.includes('Failed [strictEqual]: '), 'Report should contain Failed [strictEqual]');
        assert.ok(content.indexOf('sampleWithFailureInTestcaseAndAfter.js') > -1, 'Report should contain stack trace');
      });
  });

  it('testRun with jUnit output and errors in testcase and failure in after hook', function () {
    const testsPath = [
      path.join(__dirname, '../../asynchookstests/sampleWithErrorInTestcaseAndAfter.js')
    ];

    return runTests(testsPath, settings({
      output_folder: 'output',
      globals: {
        waitForConditionPollInterval: 20,
        waitForConditionTimeout: 50,
        retryAssertionTimeout: 50,
        reporter: function (results) {
          assert.strictEqual(results.assertions, 1);
          assert.strictEqual(results.errmessages.length, 2);
          assert.strictEqual(results.failed, 1);
          assert.ok(results.lastError instanceof Error);
          assert.ok(results.lastError.message.startsWith('Failed [strictEqual]:'), results.lastError.message);
          assert.strictEqual(typeof results.modules.sampleWithErrorInTestcaseAndAfter, 'object');
          assert.strictEqual(results.modules.sampleWithErrorInTestcaseAndAfter.assertionsCount, 1);
          assert.strictEqual(results.modules.sampleWithErrorInTestcaseAndAfter.errmessages.length, 2);
          assert.strictEqual(results.modules.sampleWithErrorInTestcaseAndAfter.failedCount, 1);
          assert.strictEqual(results.modules.sampleWithErrorInTestcaseAndAfter.skippedAtRuntime.length, 0);
          assert.strictEqual(results.modules.sampleWithErrorInTestcaseAndAfter.skipped.length, 0);
          assert.strictEqual(results.modules.sampleWithErrorInTestcaseAndAfter.completed['demo test async'].assertions.length, 0);
          assert.strictEqual(results.modules.sampleWithErrorInTestcaseAndAfter.completed['demo test async'].errors, 1);
          assert.ok(results.modules.sampleWithErrorInTestcaseAndAfter.completed['demo test async'].lastError instanceof Error);
          assert.strictEqual(results.modules.sampleWithErrorInTestcaseAndAfter.completed['demo test async'].lastError.message, 'error in testcase');
        }
      },
      output: false,
      screenshots: {
        enabled: false
      }
    }))
      .then(_ => {
        return readFilePromise('output/FIREFOX_TEST_firefox__sampleWithErrorInTestcaseAndAfter.xml');
      })
      .then(data => {
        const content = data.toString();
        assert.ok(content.includes('<system-err>'), 'Report should contain <system-err>');
        assert.ok(content.includes('<error message="error in testcase" type="error">'), 'Report should contain <error>');
        assert.ok(content.includes('Failed [strictEqual]:'), 'Report should contain Failed [strictEqual]');
        assert.ok(content.indexOf('sampleWithErrorInTestcaseAndAfter.js') > -1, 'Report should contain stack trace');
      });
  });

  it('testRun with jUnit output and failures in before and after hook', function () {
    const testsPath = [
      path.join(__dirname, '../../asynchookstests/sampleWithFailureInBeforeAndAfter.js')
    ];

    return runTests(testsPath, settings({
      output_folder: 'output',
      globals: {
        waitForConditionPollInterval: 20,
        waitForConditionTimeout: 50,
        retryAssertionTimeout: 50,
        reporter: function (results) {
          assert.strictEqual(results.assertions, 2);
          assert.strictEqual(results.errmessages.length, 2);
          assert.strictEqual(results.failed, 2);
          assert.ok(results.lastError instanceof Error);
          assert.strictEqual(typeof results.modules.sampleWithFailureInBeforeAndAfter, 'object');
          assert.strictEqual(results.modules.sampleWithFailureInBeforeAndAfter.assertionsCount, 2);
          assert.strictEqual(results.modules.sampleWithFailureInBeforeAndAfter.errmessages.length, 2);
          assert.strictEqual(results.modules.sampleWithFailureInBeforeAndAfter.failedCount, 2);
          assert.strictEqual(results.modules.sampleWithFailureInBeforeAndAfter.skippedAtRuntime.length, 0);
          assert.strictEqual(results.modules.sampleWithFailureInBeforeAndAfter.skipped.length, 0);
        }
      },
      screenshots: {
        enabled: false
      }
    }))
      .then(_ => {
        return readFilePromise('output/FIREFOX_TEST_firefox__sampleWithFailureInBeforeAndAfter.xml');
      })
      .then(data => {
        const content = data.toString();
        assert.ok(content.includes('<system-err>'), 'Report should contain <system-err>');
        assert.ok(content.includes('Failed [equal]: (0 == 1)'), 'Report should contain Failed [equal]: (0 == 1)');
        assert.ok(content.includes('Failed [strictEqual]'), 'Report should contain Failed [strictEqual]');
        assert.ok(content.includes('sampleWithFailureInBeforeAndAfter.js'), 'Report should contain stack trace');
      });
  });

  it('testRunWithJUnitOutput', function() {
    const testsPath = [
      path.join(__dirname, '../../sampletests/withsubfolders')
    ];

    return runTests(testsPath, settings({
      output_folder: 'output',
      silent: true,
      globals: {reporter: function() {}}
    }))
      .then(_ => {
        return readDirPromise(testsPath[0]);
      })
      .then(list => {
        const simpleReportFile = 'output/simple/FIREFOX_TEST_firefox__sample.xml';
        const tagsReportFile = 'output/tags/FIREFOX_TEST_firefox__sampleTags.xml';

        assert.deepStrictEqual(list, ['simple', 'tags'], 'The subfolders have not been created.');
        assert.ok(fileExistsSync(simpleReportFile), 'The simple report file was not created.');
        assert.ok(fileExistsSync(tagsReportFile), 'The tags report file was not created.');

        return readFilePromise(simpleReportFile);
      })
      .then(data => {
        const content = data.toString();
        assert.ok(/<testsuite[\s]+name="simple\.sample"[\s]+id="simple\.sample"[\s]+errors="0"[\s]+failures="0"[\s]+hostname=""[\s]+package="simple"[\s]+skipped="0"[\s]+tests="1"/.test(content),
          'Report does not contain correct testsuite information.');

        assert.ok(/<testcase[\s]+name="simpleDemoTest"[\s]+classname="simple\.sample"[\s]+time="[.\d]+"[\s]+assertions="1">/.test(content),
          'Report does not contain the correct testcase element.');
      });
  });

  it('testRun with jUnit output and describe', function() {
    const testsPath = [
      path.join(__dirname, '../../sampletests/withdescribe/basic')
    ];

    return runTests(testsPath, settings({
      src_folders: ['test/sampletests/withdescribe'],
      output_folder: 'output',
      silent: true,
      globals: {reporter: function() {}}
    }))
      .then(_ => {
        const basicReportFile = 'output/basic/FIREFOX_TEST_firefox__sample.xml';

        assert.ok(fileExistsSync(basicReportFile), 'The basic report file was not created.');

        return readFilePromise(basicReportFile);
      })
      .then(data => {
        const content = data.toString();
        assert.match(content, /<testsuite[\s]+name="basic describe test"[\s]+id="basic.sample"[\s]+/,
          'Report does not contain correct testsuite name.');

        assert.match(content, /<testcase[\s]+name="demoTest"[\s]+classname="basic describe test"/,
          'Report does not contain the correct testcase classname.');
      });
  });
});

// util to replace deprecated fs.existsSync
function fileExistsSync(path) {
  try {
    fs.statSync(path);

    return true;
  } catch (e) {
    return false;
  }
}
