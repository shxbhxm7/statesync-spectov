import { workspace } from "./workspaceScope.js";
import { createId } from "../utils/createId.js";
const DEVICE_ID_KEY = workspace.key("statesync_device_id");
const DEVICE_NAME_KEY = workspace.key("statesync_device_name");

export function getDeviceId() {
  let deviceId = localStorage.getItem(DEVICE_ID_KEY);

  if (!deviceId) {
    deviceId = createId();

    localStorage.setItem(DEVICE_ID_KEY, deviceId);
  }

  return deviceId;
}

export function getDeviceName() {
  let deviceName = localStorage.getItem(DEVICE_NAME_KEY);

  if (!deviceName) {
    const userAgent = navigator.userAgent;

    if (/iPad|Tablet/i.test(userAgent)) {
      deviceName = "Tablet";
    } else if (/Android|iPhone|Mobile/i.test(userAgent)) {
      deviceName = "Phone";
    } else if (/Windows/i.test(userAgent)) {
      deviceName = "Windows PC";
    } else if (/Macintosh/i.test(userAgent)) {
      deviceName = "Mac";
    } else if (/Linux/i.test(userAgent)) {
      deviceName = "Linux PC";
    } else {
      deviceName = "Unknown device";
    }

    localStorage.setItem(DEVICE_NAME_KEY, deviceName);
  }

  return deviceName;
}

export function setDeviceName(name) {
  localStorage.setItem(DEVICE_NAME_KEY, name.trim());
}
