import { getDeviceId, getDeviceName, setDeviceName } from "./deviceId.js";

export function saveDeviceName(value) {
  const name = value.trim();
  if (!name || name.length > 100) {
    throw new Error("Enter a device name between 1 and 100 characters.");
  }
  setDeviceName(name);
  return name;
}

export function orderDevices(devices, currentId = getDeviceId(), currentName = getDeviceName()) {
  const current = devices.find(device => device.device_id === currentId);
  const timestamp = device => Date.parse(device.updated_at) || 0;
  return [
    { ...current, device_id: currentId, device_name: currentName, updated_at: current?.updated_at ?? null },
    ...devices.filter(device => device.device_id !== currentId)
      .sort((a, b) => timestamp(b) - timestamp(a)),
  ];
}
