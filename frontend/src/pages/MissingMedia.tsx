import { Link } from 'react-router'

export function MissingMedia() {
    return (
        <section className="empty container">
            <h1>Запись не найдена</h1>
            <p>Возможно, вы её удалили.</p>
            <Link to="/media" className="button">Открыть каталог</Link>
        </section>
    )
}
