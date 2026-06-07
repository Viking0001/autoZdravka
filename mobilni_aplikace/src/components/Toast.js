import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { CheckCircle, AlertCircle } from 'lucide-react-native';

const Toast = ({ toast }) => {
  if (!toast) return null;

  return (
    <View style={[styles.toast, styles[`toast_${toast.type}`]]}>
      {toast.type === 'success' ? <CheckCircle size={18} color="#fff" /> : <AlertCircle size={18} color="#fff" />}
      <Text style={styles.toastText}>{toast.msg}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    top: 60,
    left: 20,
    right: 20,
    zIndex: 2000,
    backgroundColor: '#333',
    padding: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 10,
  },
  toast_success: {
    backgroundColor: '#00cc66',
  },
  toast_error: {
    backgroundColor: '#ff4444',
  },
  toast_info: {
    backgroundColor: '#333',
    borderColor: '#444',
    borderWidth: 1,
  },
  toastText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
});

export default React.memo(Toast);
