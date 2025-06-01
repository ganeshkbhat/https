// Import necessary testing libraries
const { expect } = require('chai');
const sinon = require('sinon');
const { describe, it, beforeEach, afterEach } = require('mocha');

// Assuming the TaskQueue class is in a file named 'taskQueue.js'
// For this example, we'll redefine it here to make the test self-contained.
// In a real project, you would typically import it:
const { TaskQueue } = require('../task.js');


describe('TaskQueue', () => {
    let taskQueue;
    let clock;
    let sleepStub;

    beforeEach(() => {
        // Use sinon.useFakeTimers to control time for testing delays
        clock = sinon.useFakeTimers();
        // Stub the actual sleep function to allow tests to control delays
        sleepStub = sinon.stub().callsFake(async (ms) => {
            clock.tick(ms); // Advance fake time by the sleep duration
            return Promise.resolve();
        });
        // Replace the global sleep with our stub for testing purposes
        global.sleep = sleepStub;

        taskQueue = new TaskQueue();
        // Suppress console logs during tests for cleaner output
        sinon.stub(console, 'log');
        sinon.stub(console, 'error');
    });

    afterEach(() => {
        clock.restore(); // Restore real timers
        sinon.restore(); // Restore all stubs and spies
        delete global.sleep; // Clean up global sleep if it was set
    });

    it('should process a task successfully on the first attempt', async () => {
        const successfulFunc = sinon.spy(async () => 'Success!');
        taskQueue.addTask(successfulFunc, 0); // No retries needed

        // Allow the queue to process the task
        await clock.runAllAsync();

        expect(successfulFunc.callCount).to.equal(1);
        expect(sleepStub.callCount).to.equal(0); // No retries, so no sleep
        expect(taskQueue.queue.length).to.equal(0);
        expect(taskQueue.isProcessing).to.be.false;
    });

    it('should retry a task and succeed after some failures', async () => {
        let attempts = 0;
        const unreliableFunc = sinon.spy(async () => {
            attempts++;
            if (attempts < 3) {
                throw new Error('Transient error');
            }
            return 'Success after retries!';
        });

        taskQueue.addTask(unreliableFunc, 2, 100); // Retry 2 times (total 3 attempts)

        await clock.runAllAsync(); // Run all async operations including retries

        expect(unreliableFunc.callCount).to.equal(3); // 1 initial + 2 retries
        expect(sleepStub.callCount).to.equal(2); // 2 retries means 2 sleeps
        expect(sleepStub.alwaysCalledWith(100)).to.be.true; // Check delayMs
        expect(taskQueue.queue.length).to.equal(0);
        expect(taskQueue.isProcessing).to.be.false;
    });

    it('should fail a task after exhausting individual maxRetries', async () => {
        const failingFunc = sinon.spy(async () => {
            throw new Error('Permanent failure');
        });

        taskQueue.addTask(failingFunc, 2, 50); // Retry 2 times (total 3 attempts)

        await clock.runAllAsync();

        expect(failingFunc.callCount).to.equal(3); // 1 initial + 2 retries
        expect(sleepStub.callCount).to.equal(2); // 2 retries means 2 sleeps
        expect(taskQueue.queue.length).to.equal(0);
        expect(taskQueue.isProcessing).to.be.false;
        // Verify that console.error was called for the final failure
        expect(console.error.calledWithMatch(/All attempts exhausted/)).to.be.true;
    });

    it('should fail a task if it signals shouldNotRetry', async () => {
        let attempts = 0;
        const permanentFailureFunc = sinon.spy(async () => {
            attempts++;
            if (attempts === 1) {
                throw new Error('Transient error, but next is permanent');
            }
            const err = new Error('Critical error, do not retry');
            err.shouldNotRetry = true;
            throw err;
        });

        taskQueue.addTask(permanentFailureFunc, 5, 100); // High maxRetries, but should stop early

        await clock.runAllAsync();

        expect(permanentFailureFunc.callCount).to.equal(2); // Initial + 1 retry
        expect(sleepStub.callCount).to.equal(1); // Only one sleep before the permanent failure
        expect(taskQueue.queue.length).to.equal(0);
        expect(taskQueue.isProcessing).to.be.false;
        expect(console.error.calledWithMatch(/Function signaled permanent failure/)).to.be.true;
    });

    it('should respect globalMaxTaskRetries for tasks', async () => {
        const limitedTaskQueue = new TaskQueue(1); // Global max 1 retry (total 2 attempts)
        const failingFunc = sinon.spy(async () => {
            throw new Error('Global limit test error');
        });

        limitedTaskQueue.addTask(failingFunc, 5, 100); // Individual maxRetries is higher

        await clock.runAllAsync();

        expect(failingFunc.callCount).to.equal(2); // 1 initial + 1 retry (due to global limit)
        expect(sleepStub.callCount).to.equal(1); // Only one sleep due to global limit
        expect(limitedTaskQueue.queue.length).to.equal(0);
        expect(limitedTaskQueue.isProcessing).to.be.false;
        expect(console.error.calledWithMatch(/All attempts exhausted.*globally/)).to.be.true;
    });

    it('should process tasks sequentially', async () => {
        const callOrder = [];
        const func1 = sinon.spy(async () => {
            callOrder.push(1);
            return 'Func1';
        });
        const func2 = sinon.spy(async () => {
            callOrder.push(2);
            return 'Func2';
        });
        const func3 = sinon.spy(async () => {
            callOrder.push(3);
            return 'Func3';
        });

        taskQueue.addTask(func1, 0);
        taskQueue.addTask(func2, 0);
        taskQueue.addTask(func3, 0);

        await clock.runAllAsync();

        expect(func1.calledOnce).to.be.true;
        expect(func2.calledOnce).to.be.true;
        expect(func3.calledOnce).to.be.true;
        expect(callOrder).to.deep.equal([1, 2, 3]); // Verify order of execution
        expect(taskQueue.queue.length).to.equal(0);
    });

    it('should re-queue failed tasks to the bottom of the queue', async () => {
        let func1Attempts = 0;
        const func1 = sinon.spy(async () => {
            func1Attempts++;
            if (func1Attempts === 1) {
                throw new Error('Func1 transient');
            }
            return 'Func1 Done';
        });
        const func2 = sinon.spy(async () => 'Func2 Done');

        taskQueue.addTask(func1, 1, 10); // Func1 will fail once and be re-queued
        taskQueue.addTask(func2, 0); // Func2 should run before Func1's retry

        // Run until func2 is processed and func1 is re-queued
        await clock.tickAsync(20); // Allow func1 to fail and func2 to run

        expect(func1.callCount).to.equal(1); // Func1 called once
        expect(func2.callCount).to.equal(1); // Func2 called once
        expect(taskQueue.queue.length).to.equal(1); // Func1 should be re-queued

        // Now run the rest, which should process func1's retry
        await clock.runAllAsync();

        expect(func1.callCount).to.equal(2); // Func1 called again
        expect(taskQueue.queue.length).to.equal(0);
        expect(taskQueue.isProcessing).to.be.false;
    });

    it('should not start processing if already processing', async () => {
        const longRunningFunc = sinon.spy(async () => {
            await sleep(100); // Simulate a long-running task
            return 'Done';
        });

        taskQueue.addTask(longRunningFunc, 0);
        expect(taskQueue.isProcessing).to.be.true; // Should be true immediately

        // Try to add another task, which should call processQueue again
        taskQueue.addTask(async () => 'Another task', 0);

        // The second call to processQueue should have been skipped
        expect(console.log.calledWith("Queue is already processing. Skipping new process call.")).to.be.true;

        await clock.runAllAsync(); // Let the long-running task finish

        expect(longRunningFunc.calledOnce).to.be.true;
        expect(taskQueue.queue.length).to.equal(0); // All tasks eventually processed
        expect(taskQueue.isProcessing).to.be.false;
    });
});
