import { Component, type ReactNode } from "react";
export default class ErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main className="empty">
          <h1>暂时无法显示这一页</h1>
          <p>重新打开会丢弃未保存的内容，不会删除画册中的作品。</p>
          <button className="primary" onClick={() => window.location.reload()}>
            重新打开
          </button>
        </main>
      );
    return this.props.children;
  }
}
