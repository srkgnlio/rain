import { useEffect, useState } from 'react';

export interface ErrorToastProps {
  message: string;
  duration?: number;
  onDismiss?: () => void;
}

export default function ErrorToast({ message, duration = 3000, onDismiss }: ErrorToastProps) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
      onDismiss?.();
    }, duration);
    return () => clearTimeout(timer);
  }, [duration, onDismiss]);

  if (!visible) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 16,
        left: '50%',
        transform: 'translateX(-50%)',
        backgroundColor: '#d32f2f',
        color: '#fff',
        padding: '10px 20px',
        borderRadius: 6,
        fontSize: 14,
        zIndex: 2000,
        boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
        maxWidth: '90vw',
        wordBreak: 'break-word',
      }}
    >
      {message}
    </div>
  );
}
