// Trang tạm cho các màn hình sẽ được xây dựng ở các đợt sau
export default function Placeholder({ title, dot, moTa }) {
  return (
    <div className="page">
      <div className="empty-state">
        <div className="empty-icon">🛠</div>
        <h2>{title}</h2>
        <p className="muted">{moTa || 'Màn hình này đang được xây dựng.'}</p>
        {dot && <span className="tag">Dự kiến hoàn thành ở đợt {dot}</span>}
      </div>
    </div>
  );
}
