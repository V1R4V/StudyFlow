// Guest data is what someone made on this device while signed out. A cached
// record carrying a firestoreId or userId was read from an account's Firestore,
// so it never counts as guest data to upload into whoever signs in next.
export function guestRecordsOnly(records) {
  if (!Array.isArray(records)) return [];
  return records.filter(record =>
    record && typeof record === 'object' && !record.firestoreId && !record.userId
  );
}
