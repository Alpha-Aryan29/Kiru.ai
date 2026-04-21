import { db } from './firebase';
import {
  collection,
  doc,
  setDoc,
  getDocs,
  query,
  orderBy,
  limit,
  serverTimestamp,
} from 'firebase/firestore';

function getIncidentMillis(incident) {
  const value = incident.timestamp ?? incident.saved_at;

  if (value && typeof value.toDate === 'function') {
    return value.toDate().getTime();
  }

  if (value && typeof value.seconds === 'number') {
    return value.seconds * 1000;
  }

  const millis = new Date(value).getTime();
  return Number.isNaN(millis) ? 0 : millis;
}

export async function saveIncident(userId, incidentData) {
  const incidentId = incidentData.scan_id || `scan_${Date.now()}`;
  const ref = doc(db, 'users', userId, 'incidents', incidentId);
  await setDoc(ref, {
    ...incidentData,
    scan_id: incidentData.scan_id || incidentId,
    timestamp: incidentData.timestamp || new Date().toISOString(),
    user_id: userId,
    saved_at: serverTimestamp(),
  });
}

export async function getIncidents(userId, maxCount = 100) {
  if (!userId) return [];

  const incidentsRef = collection(db, 'users', userId, 'incidents');
  let snap;

  try {
    const orderedQuery = query(incidentsRef, orderBy('timestamp', 'desc'), limit(maxCount));
    snap = await getDocs(orderedQuery);
  } catch (error) {
    console.warn('[FishNet] Falling back to unordered incident fetch:', error);
    snap = await getDocs(incidentsRef);
  }

  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => getIncidentMillis(b) - getIncidentMillis(a))
    .slice(0, maxCount);
}
