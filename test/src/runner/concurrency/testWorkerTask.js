const assert = require('assert');
const common = require('../../../common.js');

const WorkerTask = common.require('runner/concurrency/worker-task.js');

describe('WorkerTask output', function() {
  let previousIndex;

  beforeEach(function() {
    previousIndex = WorkerTask.prevIndex;
    WorkerTask.prevIndex = 0;
  });

  afterEach(function() {
    WorkerTask.prevIndex = previousIndex;
  });

  function createTask(settings) {
    return new WorkerTask({
      index: 0,
      label: 'chrome: tests/example.js',
      argv: {env: 'chrome'},
      settings: {
        output: true,
        live_output: false,
        silent: true,
        detailed_output: true,
        ...settings
      }
    });
  }

  it('prefixes each line with the environment when detailed output is enabled', function() {
    const task = createTask();
    task.writeToStdOut('first line\nsecond line');

    assert.deepStrictEqual(task.task_output, ['chrome first line \nchrome second line ']);
  });

  it('prefixes each line when silent mode is disabled', function() {
    const task = createTask({silent: false, detailed_output: false});
    task.writeToStdOut('first line\nsecond line');

    assert.deepStrictEqual(task.task_output, ['chrome first line \nchrome second line ']);
  });

  it('retains unprefixed output when both options are disabled', function() {
    const task = createTask({detailed_output: false});
    task.writeToStdOut('first line\nsecond line');

    assert.deepStrictEqual(task.task_output, ['first line\nsecond line']);
  });
});
