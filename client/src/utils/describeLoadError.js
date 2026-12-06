import { API_ERROR } from "../errors/ApiError.js";

export function describeLoadError(error) {
  if (error?.code === API_ERROR.NETWORK || error?.code === API_ERROR.TIMEOUT || error?.status >= 500) {
    return "Unable to reach the server. Retry when it is available. Captured local sessions remain available.";
  }
  return error?.message || "Unable to load this resource. Please retry.";
}
