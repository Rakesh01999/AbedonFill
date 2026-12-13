import React from 'react';
import ReactDOM from 'react-dom/client';

const Options = () => {
  return (
    <div style={{ padding: '24px', fontFamily: 'system-ui, sans-serif', overflowY: 'auto', width: '440px' }}>
      <h1>Options</h1>
      <p>Language: English</p>
      <button>Create Profile</button>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Options />
  </React.StrictMode>
);