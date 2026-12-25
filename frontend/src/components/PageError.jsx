import i18n from '../i18n.js';
import { Component } from 'react';

/** Shows a message when a page fails, so the menu keeps working. */
export default class PageError extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="notice error page" role="alert">
        <p>{i18n.t('pageError.text')}</p>
        <button onClick={() => location.reload()}>
          {i18n.t('pageError.reload')}
        </button>
      </div>
    );
  }
}
