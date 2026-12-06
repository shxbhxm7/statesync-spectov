const titles = { "/": "Workspace", "/dashboards": "Dashboards", "/timeline": "Recovery timeline", "/devices": "Devices", "/sync": "Sync Center", "/settings": "Settings" };
export function pageTitle(pathname) {
  const title = /^\/editor\/[^/]+$/.test(pathname) ? "Dashboard editor" : Object.hasOwn(titles, pathname) ? titles[pathname] : "Workspace";
  return `${title} | StateSync`;
}
