import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { ShieldCheck, Trash2, ArrowRight } from 'lucide-react-native';

const AutomatTab = ({ loading, runAutoOrder, logs, setLogs, navigateToMeal }) => {
  return (
    <ScrollView style={styles.tabContent} contentContainerStyle={{ paddingBottom: 20 }}>
      <TouchableOpacity
        style={[styles.runButton, loading && styles.disabledButton]}
        onPress={runAutoOrder}
        disabled={loading}
      >
        {loading ? <ActivityIndicator color="#fff" /> : (
          <>
            <ShieldCheck size={24} color="#fff" />
            <Text style={styles.runButtonText}>Spustit objednávání</Text>
          </>
        )}
      </TouchableOpacity>

      <View style={styles.logContainer}>
        <View style={styles.logHeaderRow}>
          <Text style={styles.logTitle}>Logy:</Text>
          {logs.length > 0 && (
            <TouchableOpacity onPress={() => setLogs([])} style={styles.clearBtn}>
              <Trash2 size={16} color="#ff4444" />
              <Text style={styles.clearBtnText}>Vymazat</Text>
            </TouchableOpacity>
          )}
        </View>

        {logs.length === 0 ? (
          <Text style={styles.emptyLog}>Zatím žádný výstup...</Text>
        ) : (
          <ScrollView style={styles.logScroll}>
            {logs.map((log) => {
              const hasMeta = !!(log.meta && log.meta.date);
              const LogComponent = hasMeta ? TouchableOpacity : View;

              return (
                <LogComponent
                  key={log.id}
                  onPress={hasMeta ? () => navigateToMeal(log.meta.date, log.meta.mealName) : undefined}
                  activeOpacity={0.7}
                  style={[
                    styles.logBubble,
                    log.type === 'error' && styles.logError,
                    log.type === 'success' && styles.logSuccess,
                    log.type === 'decision' && styles.logDecision,
                    log.type === 'header' && styles.logHeader,
                    hasMeta && styles.logClickable
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.logTime}>{log.time}</Text>
                    <Text style={styles.logMsg}>{log.msg}</Text>
                  </View>
                  {hasMeta && (
                    <View style={styles.logLinkIcon}>
                      <ArrowRight size={12} color="#fff" opacity={0.4} />
                    </View>
                  )}
                </LogComponent>
              );
            })}
          </ScrollView>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  tabContent: {
    flex: 1,
    padding: 16,
  },
  runButton: {
    backgroundColor: '#00cc66',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 16,
    gap: 12,
    shadowColor: '#00cc66',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
    marginBottom: 16,
  },
  disabledButton: {
    opacity: 0.6,
  },
  runButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  logContainer: {
    flex: 1,
    backgroundColor: '#111',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#222',
  },
  logHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  logTitle: {
    color: '#888',
    fontSize: 12,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#331111',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  clearBtnText: {
    color: '#ff4444',
    fontSize: 11,
    fontWeight: 'bold',
  },
  logScroll: {
    flex: 1,
  },
  logBubble: {
    padding: 12,
    borderRadius: 14,
    marginBottom: 8,
    backgroundColor: '#1a1a1a',
    borderWidth: 1,
    borderColor: '#222',
  },
  logClickable: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 24, // Space for arrow
  },
  logLinkIcon: {
    position: 'absolute',
    right: 8,
    bottom: 8,
  },
  logError: {
    borderLeftColor: '#ff4444',
    backgroundColor: '#331111',
  },
  logSuccess: {
    borderLeftColor: '#00cc66',
    backgroundColor: '#112211',
  },
  logDecision: {
    borderLeftColor: '#ffaa00',
    backgroundColor: '#222211',
  },
  logHeader: {
    borderLeftColor: '#aa44ff',
    backgroundColor: '#221133',
  },
  logTime: {
    color: '#666',
    fontSize: 10,
    marginBottom: 2,
  },
  logMsg: {
    color: '#ccc',
    fontSize: 13,
  },
  emptyLog: {
    color: '#444',
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 20,
  },
});

export default React.memo(AutomatTab);
