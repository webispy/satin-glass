const pad = (n: number) => String(n).padStart(2, '0');
/** "HH:mm" (24 h) from hours and minutes: the value TimeWheel and TimePicker take and give.
    @param h the hour, 0–23
    @param m the minute, 0–59
    @returns the time with each part zero-padded, e.g. '07:05' */
export const toTimeString = (h: number, m: number) => `${pad(h)}:${pad(m)}`;
