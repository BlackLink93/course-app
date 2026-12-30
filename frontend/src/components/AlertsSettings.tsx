import { useEffect, useState } from 'react'
import { useReleases } from '../hooks/useReleases'
import { alertsOn, alertsSupported, saveSchedule, turnAlertsOff, turnAlertsOn, worksInBackground } from '../lib/alerts'
import { pickReleases } from '../lib/releases'
import { today } from '../lib/text'
import { useStore } from '../store/context'

// Раздел настроек «Уведомления о новых сериях».
export function AlertsSettings() {
    const { userId, items, notify } = useStore()
    const releases = useReleases()
    const [on, setOn] = useState(() => alertsOn(userId))
    const [background, setBackground] = useState(false)
    const [pending, setPending] = useState(false)

    useEffect(() => {
        if (!on) return
        let active = true
        void worksInBackground().then((value) => { if (active) setBackground(value) })
        return () => { active = false }
    }, [on])

    async function toggle() {
        setPending(true)
        try {
            if (on) {
                await turnAlertsOff()
                setOn(false)
                notify('info', 'Уведомления выключены')
            } else if (await turnAlertsOn(userId)) {
                setOn(true)
                notify('success', 'Уведомления включены')
                await saveSchedule(pickReleases(items, releases, today(), []))
            } else {
                notify('error', 'Браузер не разрешил уведомления',
                    'Разрешите их для этого сайта: значок слева от адреса → Уведомления.')
            }
        } catch {
            notify('error', 'Не получилось изменить уведомления', 'Попробуйте ещё раз.')
        } finally {
            setPending(false)
        }
    }

    return (
        <section>
            <h2>Уведомления о новых сериях</h2>
            {alertsSupported() ? (
                <>
                    <p>Сообщим, когда у сериала из «Смотрю» или «Просмотрено» выйдет новая серия.</p>
                    <button type="button" className={on ? 'button button-outline' : 'button'} disabled={pending}
                        aria-pressed={on} onClick={() => void toggle()}>
                        {on ? 'Выключить уведомления' : 'Включить уведомления'}
                    </button>
                    <p className="hint">
                        {on && background
                            ? 'Приходят и при закрытом сайте. Браузер проверяет сам, обычно не чаще раза в день.'
                            : 'Приходят, когда сайт открыт или вы его открываете. Чтобы приходили и при закрытом сайте, установите КиноВечер как приложение в Chrome или Edge и включите уведомления в нём. На iPhone так не получится: система этого не умеет.'}
                    </p>
                </>
            ) : (
                <p className="hint">
                    Этот браузер не показывает уведомления сайтов. На iPhone сначала добавьте КиноВечер на экран «Домой».
                </p>
            )}
        </section>
    )
}
