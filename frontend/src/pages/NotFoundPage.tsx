import { Link } from 'react-router'

export function NotFoundPage() {
    return (
        <section className="empty container">
            <h1>Такой страницы нет</h1>
            <p>Проверьте адрес или вернитесь на главную.</p>
            <Link to="/" className="button">На главную</Link>
        </section>
    )
}
