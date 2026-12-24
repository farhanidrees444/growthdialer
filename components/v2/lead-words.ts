/** Words for a lead's status and list, in one place. */
export const STATUS: Record<string, string> = {
  new: 'New', queued: 'New', contacted: 'Contacted', connected: 'Contacted', interested: 'Interested', callback: 'Call back',
  meeting_booked: 'Meeting booked', not_interested: 'Not interested', dnc: 'Do not call', do_not_call: 'Do not call', done: 'Done',
  wrong_number: 'Wrong number', invalid_phone: 'Number not valid', tried: 'Tried',
};
/** Where a lead came from, in words. Imports carry the name of their list. */
export const listName = (source: string) => (source === 'manual' ? 'Added by hand' : source === 'import' ? 'Imported' : source);
