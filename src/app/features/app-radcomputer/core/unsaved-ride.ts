/** Kopf der laufenden Aufzeichnung im `localStorage` (`RideRecorder`), die Strecke liegt daneben. */
export const RIDE_KEY = 'radcomputer.ride.v3';

/** Liegt im Radcomputer eine Fahrt, die noch niemand gespeichert hat? Ohne ihn dafür zu laden. */
export function hasUnsavedRide(): boolean {
  try {
    return localStorage.getItem(RIDE_KEY) !== null;
  } catch {
    return false;
  }
}
