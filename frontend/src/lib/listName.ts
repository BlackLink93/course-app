// Имя для общих списков помним в этом браузере, чтобы не вводить каждый раз.
const storageKey = 'kinovecher-list-name'

export function readListName(userId: string): string {
    try {
        return localStorage.getItem(`${storageKey}:${userId}`) ?? ''
    } catch {
        return ''
    }
}

export function saveListName(userId: string, name: string): void {
    try { localStorage.setItem(`${storageKey}:${userId}`, name) } catch { /* ignore */ }
}
