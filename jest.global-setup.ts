/** Every run in UTC, wherever it runs: dates in the tests mean the same on any computer. */
export default function globalSetup(): void {
  process.env["TZ"] = "UTC";
}
