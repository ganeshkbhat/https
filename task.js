/**
 * A utility function to introduce a delay.
 * @param {number} ms The delay in milliseconds.
 * @returns {Promise<void>} A promise that resolves after the specified delay.
 */
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Represents a task to be processed by the queue, including its retry logic.
 * @typedef {object} Task
 * @property {Function} func The asynchronous function to execute.
 * @property {number} maxRetries The maximum number of times to retry this specific task.
 * @property {number} delayMs The delay in milliseconds between retries for this task.
 * @property {number} currentAttempt The current attempt number for this task (starts at 0).
 * @property {string} id A unique identifier for the task.
 */

/**
 * Implements an asynchronous task queue with retry capabilities,
 * including a global retry limit and a permanent failure signal.
 */
class TaskQueue {
    /**
     * @param {number} [globalMaxTaskRetries=Infinity] An optional global limit on how many times any task can be re-queued.
     * A task's current attempt will be capped by this value, even if its
     * individual maxRetries is higher. Defaults to Infinity (no global limit).
     */
    constructor(globalMaxTaskRetries = Infinity) {
        /** @type {Task[]} */
        this.queue = [];
        this.isProcessing = false;
        this.taskCounter = 0; // To generate unique IDs for tasks
        this.globalMaxTaskRetries = globalMaxTaskRetries;
        console.log(`TaskQueue initialized. Global max task retries: ${this.globalMaxTaskRetries === Infinity ? 'None (Infinity)' : this.globalMaxTaskRetries}.`);
    }

    /**
     * Adds a new task to the queue.
     * @param {Function} func The asynchronous function to execute. It should return a Promise.
     * If the function throws an error with a property `shouldNotRetry: true`,
     * the task will not be re-queued regardless of its retry count.
     * @param {number} maxRetries The maximum number of times to retry this function (per task).
     * @param {number} [delayMs=1000] The delay in milliseconds between retries (defaults to 1000ms).
     * @returns {string} The ID of the added task.
     */
    addTask(func, maxRetries, delayMs = 1000) {
        const taskId = `task-${this.taskCounter++}-${Date.now()}`;
        const newTask = {
            id: taskId,
            func,
            maxRetries,
            delayMs,
            currentAttempt: 0 // Initialize attempt count for this specific task
        };
        this.queue.push(newTask);
        console.log(`Task ${taskId} added to queue. Current queue size: ${this.queue.length}`);
        // Start processing if not already doing so
        this.processQueue();
        return taskId;
    }

    /**
     * Processes tasks from the queue sequentially.
     * This method ensures only one processing loop runs at a time.
     */
    async processQueue() {
        if (this.isProcessing) {
            console.log("Queue is already processing. Skipping new process call.");
            return;
        }

        this.isProcessing = true;
        console.log("Starting queue processing...");

        while (this.queue.length > 0) {
            const task = this.queue.shift(); // Get the first task from the queue
            console.log(`Processing task ${task.id}. Attempt ${task.currentAttempt + 1}/${task.maxRetries + 1} (Queue Global Limit: ${this.globalMaxTaskRetries === Infinity ? 'None' : this.globalMaxTaskRetries}).`);

            try {
                const result = await task.func();
                console.log(`Task ${task.id} succeeded on attempt ${task.currentAttempt + 1}. Result:`, result);
                // Task succeeded, no more retries needed for this task
                // You could emit an event here or call a callback for success
            } catch (error) {
                task.currentAttempt++; // Increment attempt count for this task
                console.error(`Task ${task.id} failed on attempt ${task.currentAttempt}. Error:`, error.message);

                // Check for permanent failure signal from the function itself
                if (error && error.shouldNotRetry) {
                    console.error(`Task ${task.id}: Function signaled permanent failure. Will NOT retry.`);
                    // Task failed permanently due to specific error condition
                    // You could emit an event here for specific permanent failure
                }
                // Check if retries are remaining based on both individual and global limits
                else if (task.currentAttempt <= task.maxRetries && task.currentAttempt <= this.globalMaxTaskRetries) {
                    console.log(`Task ${task.id}: Retries remaining. Re-queueing for attempt ${task.currentAttempt + 1} in ${task.delayMs}ms.`);
                    // Re-add the task to the bottom of the queue for retry
                    await sleep(task.delayMs);
                    this.queue.push(task);
                    console.log(`Task ${task.id} re-queued. Current queue size: ${this.queue.length}`);
                } else {
                    console.error(`Task ${task.id}: All attempts exhausted (${task.currentAttempt} out of ${task.maxRetries} allowed individually, or ${this.globalMaxTaskRetries} globally). Global Final Error:`, error);
                    // Task failed permanently after all retries
                    // You could emit an event here or call a callback for permanent failure
                }
            }
            // Add a small pause between tasks to prevent tight loops, especially if tasks are fast
            await sleep(10);
        }

        this.isProcessing = false;
        console.log("Queue processing finished. Queue is empty.");
    }
}

module.exports = {TaskQueue};


// // --- Example Usage ---

// // 1. Task Queue with no global retry limit (default)
// const myTaskQueue = new TaskQueue();

// // 2. Task Queue with a global max of 2 retries for any task (total attempts 3)
// const limitedTaskQueue = new TaskQueue(2);


// // Example functions for myTaskQueue (no global limit)
// console.log("\n--- MyTaskQueue Examples (No Global Limit) ---");

// // Task A: Eventually succeeds after 2 failures (3 attempts total)
// let successCounterA = 0;
// myTaskQueue.addTask(async () => {
//     successCounterA++;
//     console.log(`  (Inside Task A) Attempt ${successCounterA}`);
//     if (successCounterA < 3) {
//         throw new Error(`Simulated transient error A-${successCounterA}`);
//     }
//     return `Data fetched successfully by A on attempt ${successCounterA}!`;
// }, 3, 500); // Individual maxRetries: 3

// // Task B: Always fails, but signals permanent failure on 2nd attempt
// let failCounterB = 0;
// myTaskQueue.addTask(async () => {
//     failCounterB++;
//     console.log(`  (Inside Task B) Attempt ${failCounterB}`);
//     if (failCounterB === 1) {
//         throw new Error(`Simulated transient error B-${failCounterB}`);
//     } else {
//         const err = new Error(`Simulated permanent failure B-${failCounterB}`);
//         err.shouldNotRetry = true; // Signal permanent failure
//         throw err;
//     }
// }, 5, 200); // Individual maxRetries: 5 (won't be fully used)


// // Example functions for limitedTaskQueue (Global max 2 retries)
// console.log("\n--- LimitedTaskQueue Examples (Global Max 2 Retries) ---");

// // Task C: Individual maxRetries 5, but global max is 2. Will stop retrying after 2 attempts.
// let failCounterC = 0;
// limitedTaskQueue.addTask(async () => {
//     failCounterC++;
//     console.log(`  (Inside Task C) Attempt ${failCounterC}`);
//     throw new Error(`Simulated error C-${failCounterC}`);
// }, 5, 300); // Individual maxRetries: 5

// // Task D: Individual maxRetries 1. Will stop after 1 attempt as individual limit is met before global.
// let failCounterD = 0;
// limitedTaskQueue.addTask(async () => {
//     failCounterD++;
//     console.log(`  (Inside Task D) Attempt ${failCounterD}`);
//     throw new Error(`Simulated error D-${failCounterD}`);
// }, 1, 100); // Individual maxRetries: 1

// // Add a new task to the main queue dynamically
// setTimeout(() => {
//     console.log("\n--- Adding a new task to myTaskQueue dynamically ---");
//     myTaskQueue.addTask(async () => {
//         console.log("  (Inside new dynamic function E)");
//         return "Dynamic task E completed!";
//     }, 0); // Task E: No retries
// }, 2000);
