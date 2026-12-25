
const { Worker } = require("bullmq");
const connection = require("../queues/redis");

const emailWorker = new Worker(
  "emailQueue",
  async (job) => {
    switch (job.name) {
      case "send-email":
        console.log("Processing email job:", job.id);

        // Email sending logic will be connected here.
        // Use your existing Nodemailer configuration.

        break;

      default:
        throw new Error(`Unknown job type: ${job.name}`);
    }
  },
  {
    connection,
    concurrency: 5,
  }
);

emailWorker.on("completed", (job) => {
  console.log(`Job ${job.id} completed`);
});

emailWorker.on("failed", (job, err) => {
  console.error(`Job ${job?.id} failed:`, err.message);
});

emailWorker.on("error", (err) => {
  console.error("Worker error:", err);
});

console.log("MISE email worker started");

async function shutdown() {
  await emailWorker.close();
  await connection.quit();
  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
