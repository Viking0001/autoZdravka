import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, TextInput, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, RefreshCcw, Trash2, Plus, Zap, ZapOff } from 'lucide-react-native';

const SettingsModal = ({ 
  showSettings, 
  setShowSettings, 
  username, 
  setUsername, 
  password, 
  setPassword, 
  loading, 
  syncHistory, 
  clearAllHistory, 
  autoRunOnLaunch, 
  toggleAutoRun,
  backgroundEnabled,
  setBackgroundEnabled,
  backgroundMode,
  setBackgroundMode,
  backgroundDay,
  setBackgroundDay,
  saveData,
  newIgnore, 
  setNewIgnore, 
  addIgnore, 
  ignoredDays, 
  removeIgnore 
}) => {
  if (!showSettings) return null;

  const weekDays = ['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'];

  return (
    <View style={styles.settingsOverlay}>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={styles.settingsHeader}>
          <Text style={styles.settingsTitle}>Nastavení</Text>
          <TouchableOpacity onPress={() => setShowSettings(false)}>
            <X size={28} color="#fff" />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.settingsScroll}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Přihlašovací údaje</Text>
            <TextInput 
              style={styles.input} 
              placeholder="Uživatel" 
              placeholderTextColor="#666"
              value={username}
              onChangeText={setUsername}
            />
            <TextInput 
              style={styles.input} 
              placeholder="Heslo" 
              placeholderTextColor="#666"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Synchronizace a správa</Text>
            <TouchableOpacity 
              style={[styles.syncBtn, loading && styles.disabledButton]} 
              onPress={syncHistory}
              disabled={loading}
            >
              {loading ? <ActivityIndicator color="#fff" size="small" /> : (
                <>
                  <RefreshCcw size={18} color="#fff" />
                  <Text style={styles.syncBtnText}>Synchronizovat historii z webu</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.syncBtn, { backgroundColor: '#331111', marginTop: 10, marginBottom: 0 }]} 
              onPress={clearAllHistory}
            >
              <Trash2 size={18} color="#ff4444" />
              <Text style={[styles.syncBtnText, { color: '#ff4444' }]}>Smazat celou historii</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Automatizace na pozadí (Nativní)</Text>
            <View style={styles.row}>
              <TouchableOpacity 
                style={[styles.toggleBtn, backgroundEnabled && styles.activeToggle, { flex: 1 }]} 
                onPress={() => {
                  const newVal = !backgroundEnabled;
                  setBackgroundEnabled(newVal);
                  saveData(null, { backgroundEnabled: newVal });
                }}
              >
                <View style={styles.toggleBtnContent}>
                  {backgroundEnabled ? <Zap size={16} color="#00cc66" /> : <ZapOff size={16} color="#666" />}
                  <Text style={styles.toggleText}>
                    {backgroundEnabled ? 'ZAPNUTO' : 'VYPNUTO'}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {backgroundEnabled && (
              <View style={{ marginTop: 16 }}>
                <Text style={styles.label}>Frekvence:</Text>
                <View style={styles.row}>
                  <TouchableOpacity 
                    style={[styles.smallToggle, backgroundMode === 'daily' && styles.activeToggle, { flex: 1 }]} 
                    onPress={() => {
                        setBackgroundMode('daily');
                        saveData(null, { backgroundMode: 'daily' });
                    }}
                  >
                    <Text style={styles.toggleText}>Denně</Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    style={[styles.smallToggle, backgroundMode === 'weekly' && styles.activeToggle, { flex: 1 }]} 
                    onPress={() => {
                        setBackgroundMode('weekly');
                        saveData(null, { backgroundMode: 'weekly' });
                    }}
                  >
                    <Text style={styles.toggleText}>Týdně</Text>
                  </TouchableOpacity>
                </View>

                {backgroundMode === 'weekly' && (
                  <View style={{ marginTop: 16 }}>
                    <Text style={styles.label}>Den v týdnu:</Text>
                    <View style={styles.dayGrid}>
                      {['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'].map((day, idx) => (
                        <TouchableOpacity 
                          key={idx}
                          style={[styles.dayChip, backgroundDay === idx && styles.activeDayChip]}
                          onPress={() => {
                              setBackgroundDay(idx);
                              saveData(null, { backgroundDay: idx });
                          }}
                        >
                          <Text style={[styles.dayChipText, backgroundDay === idx && styles.activeDayChipText]}>{day}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            )}
            
            <Text style={styles.cardInfo}>
              {backgroundEnabled 
                ? 'Běží automaticky i když je aplikace zavřená. Interval je spravován systémem (cca každých 24h).' 
                : 'Aplikace nebude na pozadí nic provádět.'}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Automatizace při spuštění</Text>
            <View style={styles.row}>
              <TouchableOpacity 
                style={[styles.toggleBtn, autoRunOnLaunch && styles.activeToggle, { flex: 1 }]} 
                onPress={toggleAutoRun}
              >
                <Text style={styles.toggleText}>
                  {autoRunOnLaunch ? 'ZAPNUTO (Rychlý start)' : 'VYPNUTO'}
                </Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.cardInfo}>
              Vhodné pro MacroDroid nebo ruční spouštění. Aplikace začne objednávat hned po otevření.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Ignorované dny / data</Text>
            <View style={styles.ignoreInputArea}>
              <TextInput 
                style={[styles.input, { flex: 1, marginBottom: 0 }]} 
                placeholder="např. sobota" 
                placeholderTextColor="#666"
                value={newIgnore}
                onChangeText={setNewIgnore}
              />
              <TouchableOpacity style={styles.addBtn} onPress={addIgnore}>
                <Plus size={24} color="#fff" />
              </TouchableOpacity>
            </View>
            <View style={styles.ignoreChips}>
              {ignoredDays.map(id => (
                <View key={id} style={styles.chip}>
                  <Text style={styles.chipText}>{id}</Text>
                  <TouchableOpacity onPress={() => removeIgnore(id)}>
                    <Trash2 size={14} color="#ff4444" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>
          <View style={{ height: 40 }} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  settingsOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
    zIndex: 1000,
  },
  settingsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  settingsTitle: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
  },
  settingsScroll: {
    flex: 1,
    padding: 16,
  },
  card: {
    backgroundColor: '#111',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#222',
    marginBottom: 16,
  },
  cardTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  label: {
    color: '#888',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: '#222',
    color: '#fff',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
  },
  syncBtn: {
    backgroundColor: '#1a1a1a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: '#333',
  },
  syncBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  disabledButton: {
    opacity: 0.6,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  toggleBtn: {
    backgroundColor: '#222',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#333',
    minWidth: 100,
    alignItems: 'center',
  },
  toggleBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  smallToggle: {
    backgroundColor: '#222',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#333',
    alignItems: 'center',
  },
  activeToggle: {
    backgroundColor: '#00cc6633',
    borderColor: '#00cc66',
  },
  toggleText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  cardInfo: {
    color: '#666',
    fontSize: 12,
    marginTop: 8,
    fontStyle: 'italic',
  },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dayChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#1a1a1a',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#333',
  },
  activeDayChip: {
    backgroundColor: '#00cc66',
    borderColor: '#00cc66',
  },
  dayChipText: {
    color: '#888',
    fontSize: 12,
    fontWeight: 'bold',
  },
  activeDayChipText: {
    color: '#fff',
  },
  ignoreInputArea: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  addBtn: {
    backgroundColor: '#333',
    width: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ignoreChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    backgroundColor: '#222',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#333',
  },
  chipText: {
    color: '#AAA',
    fontSize: 12,
  },
});

export default React.memo(SettingsModal);
