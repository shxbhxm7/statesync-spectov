import { getDeviceId, getDeviceName } from "../state/deviceId.js";

function formatLastActive(value) {
  if (!value) {
    return "No saved state";
  }

  const minutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(value).getTime()) / 60000),
  );

  if (minutes < 1) {
    return "Just now";
  }

  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours} hr ago`;
  }

  const days = Math.floor(hours / 24);

  if (days === 1) {
    return "Yesterday";
  }

  return `${days} days ago`;
}

export default function DeviceList({ devices = [] }) {
  const currentDeviceId = getDeviceId();

  const currentDevice = devices.find(
    (device) => device.device_id === currentDeviceId,
  );

  const visibleDevices = currentDevice
    ? devices
    : [
        {
          device_id: currentDeviceId,
          device_name: getDeviceName(),
          updated_at: null,
        },
        ...devices,
      ];

  return (
    <section className="devices-section">
      <h2 className="section-title">Your devices</h2>

      <div className="device-list">
        {visibleDevices.map((device) => {
          const isCurrent = device.device_id === currentDeviceId;

          const name =
            device.device_name ||
            (isCurrent
              ? getDeviceName()
              : `Device ${device.device_id.slice(0, 8)}`);

          return (
            <div className="device-row" key={device.device_id}>
              <span className="device-name">
                {name}

                {isCurrent && (
                  <span className="current-device-label"> (this device)</span>
                )}
              </span>

              <span
                className={`device-status ${isCurrent ? "device-current" : ""}`}
              >
                {isCurrent
                  ? "Current device"
                  : formatLastActive(device.updated_at)}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
