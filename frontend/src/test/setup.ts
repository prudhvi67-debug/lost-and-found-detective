import "@testing-library/jest-dom/vitest";

// Provide clean URL.createObjectURL / revokeObjectURL mocks in jsdom for file upload preview tests
if (typeof URL.createObjectURL !== "function") {
  URL.createObjectURL = () => "blob:mock-preview-url";
}
if (typeof URL.revokeObjectURL !== "function") {
  URL.revokeObjectURL = () => {};
}
