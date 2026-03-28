const keyframesStyle = `
@keyframes kiro-spin {
  to { transform: rotate(360deg); }
}
`;

export default function LoadingSpinner() {
  return (
    <>
      <style>{keyframesStyle}</style>
      <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
        <div
          style={{
            width: 32,
            height: 32,
            border: '3px solid #333',
            borderTopColor: '#4caf50',
            borderRadius: '50%',
            animation: 'kiro-spin 0.8s linear infinite',
          }}
        />
      </div>
    </>
  );
}
