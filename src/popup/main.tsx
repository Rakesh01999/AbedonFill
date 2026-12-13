import React from 'react';
import ReactDOM from 'react-dom/client';

const Popup = () => {
  const inspectPage = async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      chrome.runtime.sendMessage({ action: 'INJECT_AND_INSPECT', tabId: tab.id }, (response) => {
        console.log('Inspection result:', response);
      });
    }
  };

  return (
    <div style={{ width: '300px', padding: '16px' }}>
      <h1>AbedonFill</h1>
      <button onClick={inspectPage}>Inspect Current Page</button>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Popup />
  </React.StrictMode>
);
