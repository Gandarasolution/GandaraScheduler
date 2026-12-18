export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "object" && error !== null) {
    if ("message" in error && typeof error.message === "string") {
      return error.message;
    }
    if ("response" in error && typeof error.response === "object" && error.response !== null) {
      const response = error.response;
      if ("data" in response) {
        const data = response.data;
        if (typeof data === "object" && data !== null && "message" in data && typeof data.message === "string") {
          return data.message;
        }
      }
    }
  }
  return fallback;
}
