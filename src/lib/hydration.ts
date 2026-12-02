export function subscribeToNothing() {
  return () => {};
}

export function clientReady() {
  return true;
}

export function serverNotReady() {
  return false;
}
