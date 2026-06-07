import React from 'react';
import { View, Text, TouchableOpacity, FlatList, ActivityIndicator, TextInput, StyleSheet } from 'react-native';
import { Minus, Plus, ShieldCheck, Trash2, AlertCircle, X, Star } from 'lucide-react-native';

const HistoryTab = ({ 
  historyLoading, 
  filteredHistory, 
  searchQuery, 
  setSearchQuery, 
  historyFilter,
  setHistoryFilter,
  updateScore, 
  toggleBan, 
  toggleFavorite,
  deleteMeal 
}) => {
  const renderItem = ({ item }) => {
    const [name, data] = item;
    const isFav = data.isFavorite;
    
    return (
      <View style={[
        styles.mealCard, 
        data.isBanned && styles.bannedCard,
        isFav && styles.favoriteCard
      ]}>
        <View style={styles.mealInfo}>
          <Text style={[styles.mealName, data.isBanned && styles.bannedText]}>
            {isFav && "⭐ "}{name}
          </Text>
          <Text style={styles.mealStats}>
            Objednáno: {data.count}x | Auto: {data.autoDates?.length || 0}x
            {data.isBanned && " | 🚫 ZAKÁZÁNO"}
            {isFav && " | 🌟 OBLÍBENÉ"}
          </Text>
        </View>
        
        <View style={styles.controls}>
          {!data.isBanned && (
            <>
              <TouchableOpacity onPress={() => updateScore(name, -1)} style={styles.controlBtn}>
                <Minus size={20} color="#fff" />
              </TouchableOpacity>
              
              <View style={styles.scoreBox}>
                <Text style={styles.scoreText}>{data.count}</Text>
              </View>

              <TouchableOpacity onPress={() => updateScore(name, 1)} style={styles.controlBtn}>
                <Plus size={20} color="#fff" />
              </TouchableOpacity>

              <TouchableOpacity 
                onPress={() => toggleFavorite(name)} 
                style={[styles.controlBtn, isFav && styles.favActiveBtn]}
              >
                <Star size={20} color={isFav ? "#ffcc00" : "#666"} fill={isFav ? "#ffcc00" : "transparent"} />
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity 
            onPress={() => toggleBan(name)} 
            style={[styles.controlBtn, data.isBanned && styles.banActiveBtn]}
          >
            <ShieldCheck size={20} color={data.isBanned ? "#ff4444" : "#666"} />
          </TouchableOpacity>

          <TouchableOpacity onPress={() => deleteMeal(name)} style={[styles.controlBtn, styles.deleteBtn]}>
            <Trash2 size={20} color="#ff4444" />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.searchBar}>
        <TextInput 
          style={styles.searchInput}
          placeholder="Hledat v historii..."
          placeholderTextColor="#666"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery !== '' && (
          <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearSearch}>
            <X size={18} color="#888" />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.filterContainer}>
        <TouchableOpacity 
          onPress={() => setHistoryFilter('all')} 
          style={[styles.filterChip, historyFilter === 'all' && styles.filterChipActive]}
        >
          <Text style={[styles.filterChipText, historyFilter === 'all' && styles.filterChipTextActive]}>Vše</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          onPress={() => setHistoryFilter('fav')} 
          style={[styles.filterChip, historyFilter === 'fav' && styles.filterChipActive]}
        >
          <Star size={14} color={historyFilter === 'fav' ? "#fff" : "#666"} fill={historyFilter === 'fav' ? "#fff" : "transparent"} />
          <Text style={[styles.filterChipText, historyFilter === 'fav' && styles.filterChipTextActive]}>Oblíbené</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          onPress={() => setHistoryFilter('banned')} 
          style={[styles.filterChip, historyFilter === 'banned' && styles.filterChipActive]}
        >
          <ShieldCheck size={14} color={historyFilter === 'banned' ? "#fff" : "#666"} />
          <Text style={[styles.filterChipText, historyFilter === 'banned' && styles.filterChipTextActive]}>Zakázané</Text>
        </TouchableOpacity>
      </View>

      {historyLoading ? (
        <View style={styles.tabLoader}>
          <ActivityIndicator size="large" color="#00cc66" />
          <Text style={styles.loaderText}>Načítám historii...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredHistory}
          renderItem={renderItem}
          keyExtractor={item => item[0]}
          style={styles.historyList}
          contentContainerStyle={{ paddingBottom: 20 }}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <AlertCircle size={48} color="#444" />
              <Text style={styles.emptyStateText}>Historie je zatím prázdná.</Text>
              <Text style={styles.emptyStateSub}>Objednej si něco nebo pusť automat.</Text>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    margin: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#222',
  },
  searchInput: {
    flex: 1,
    color: '#fff',
    paddingVertical: 12,
  },
  clearSearch: {
    padding: 8,
  },
  filterContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#1a1a1a',
    borderWidth: 1,
    borderColor: '#333',
  },
  filterChipActive: {
    backgroundColor: '#00cc66',
    borderColor: '#00cc66',
  },
  filterChipText: {
    color: '#666',
    fontSize: 12,
    fontWeight: 'bold',
  },
  filterChipTextActive: {
    color: '#fff',
  },
  tabLoader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loaderText: {
    color: '#888',
    fontSize: 14,
  },
  historyList: {
    flex: 1,
    paddingHorizontal: 16,
  },
  mealCard: {
    backgroundColor: '#111',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#222',
  },
  bannedCard: {
    opacity: 0.6,
    borderColor: '#331111',
    backgroundColor: '#110505',
    borderStyle: 'dashed',
  },
  favoriteCard: {
    borderColor: '#ffcc0066',
    backgroundColor: '#ffcc000a',
    borderWidth: 1.5,
  },
  mealInfo: {
    marginBottom: 12,
  },
  mealName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  bannedText: {
    color: '#888',
    textDecorationLine: 'line-through',
  },
  mealStats: {
    color: '#666',
    fontSize: 12,
    marginTop: 4,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  controlBtn: {
    backgroundColor: '#222',
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#333',
  },
  banActiveBtn: {
    borderColor: '#ff444433',
    backgroundColor: '#ff444411',
  },
  favActiveBtn: {
    borderColor: '#ffcc0033',
    backgroundColor: '#ffcc0011',
  },
  deleteBtn: {
    marginLeft: 'auto',
    borderColor: '#ff444433',
  },
  scoreBox: {
    minWidth: 40,
    alignItems: 'center',
  },
  scoreText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  emptyState: {
    alignItems: 'center',
    marginTop: 60,
    gap: 12,
  },
  emptyStateText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  emptyStateSub: {
    color: '#666',
    fontSize: 14,
  },
});

export default React.memo(HistoryTab);
