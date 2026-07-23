import React, { useEffect } from 'react';
import { Platform, Modal, View, StyleSheet } from 'react-native';

const WebCompatibleModal = ({ visible, transparent = true, animationType = 'slide', onRequestClose, children, style, ...props }) => {
  // Handle escape key for web
  useEffect(() => {
    if (Platform.OS === 'web' && visible) {
      const handleEscapeKey = (event) => {
        if (event.key === 'Escape' && onRequestClose) {
          onRequestClose();
        }
      };
      
      // Prevent body scroll when modal is open
      document.body.style.overflow = 'hidden';
      document.addEventListener('keydown', handleEscapeKey);
      
      return () => {
        document.body.style.overflow = 'unset';
        document.removeEventListener('keydown', handleEscapeKey);
      };
    }
  }, [visible, onRequestClose]);

  if (Platform.OS === 'web') {
    // For web, create a custom modal overlay
    if (!visible) return null;
    
    return (
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: transparent ? 'rgba(0, 0, 0, 0.5)' : '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: 20,
          animation: animationType === 'slide' ? 'slideIn 0.3s ease-out' : 'fadeIn 0.3s ease-out',
        }}
        onClick={(e) => {
          // Close modal when clicking outside
          if (e.target === e.currentTarget && onRequestClose) {
            onRequestClose();
          }
        }}
      >
        <style jsx>{`
          @keyframes slideIn {
            from { 
              opacity: 0; 
              transform: translateY(-20px); 
            }
            to { 
              opacity: 1; 
              transform: translateY(0); 
            }
          }
          @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
          }
        `}</style>
        <div
          style={{
            maxHeight: '90vh',
            maxWidth: '95vw',
            width: '100%',
            overflow: 'auto',
            animation: 'slideIn 0.3s ease-out',
            ...style,
          }}
          onClick={(e) => e.stopPropagation()} // Prevent closing when clicking inside modal
        >
          {children}
        </div>
      </div>
    );
  }
  
  // For mobile, use standard React Native Modal
  return (
    <Modal
      visible={visible}
      transparent={transparent}
      animationType={animationType}
      onRequestClose={onRequestClose}
      {...props}
    >
      {children}
    </Modal>
  );
};

export default WebCompatibleModal;