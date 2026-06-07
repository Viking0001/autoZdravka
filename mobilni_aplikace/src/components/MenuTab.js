import React, { useRef, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, StyleSheet, Alert, Animated, RefreshControl } from 'react-native';
import { Calendar, Info, Zap, ZapOff } from 'lucide-react-native';

const MenuTab = ({
  loading,
  menuDays,
  refreshMenu,
  getShortName,
  manualOrder,
  manualOrderStates,
  history,
  pendingScroll,
  setPendingScroll,
  ignoredDays,
  toggleDateIgnore
}) => {
  const scrollRef = useRef(null);
  const layoutMap = useRef({});
  const dayOffsets = useRef({});
  const [highlightedMeal, setHighlightedMeal] = useState(null);

  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (pendingScroll && !loading) {
      const { date, mealName } = pendingScroll;
      const key = mealName ? `${date}-${mealName}` : null;

      const timer = setTimeout(() => {
        const y = key ? layoutMap.current[key] : dayOffsets.current[date];
        if (y !== undefined) {
          scrollRef.current?.scrollTo({ y: y - 10, animated: true });

          if (key) {
            setHighlightedMeal(key);
          } else {
            setHighlightedMeal(`${date}-PULSE`);
          }

          Animated.sequence([
            Animated.timing(pulseAnim, { toValue: 1.05, duration: 200, useNativeDriver: true }),
            Animated.timing(pulseAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
            Animated.timing(pulseAnim, { toValue: 1.05, duration: 200, useNativeDriver: true }),
            Animated.timing(pulseAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
          ]).start();

          setTimeout(() => setHighlightedMeal(null), 2000);
        }
      }, 300);

      return () => clearTimeout(timer);
    }
  }, [pendingScroll, loading, pulseAnim]);

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        style={styles.tabContent}
        contentContainerStyle={{ paddingBottom: 20 }}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={refreshMenu}
            tintColor="#00cc66"
            colors={['#00cc66']}
            progressBackgroundColor="#111"
          />
        }
      >
        {menuDays.map((day, i) => {
          const isTargetDay = highlightedMeal && highlightedMeal.startsWith(`${day.date}-`);
          const isIgnored = ignoredDays.includes(day.date);
          const hasOrderedMeal = day.meals.some(meal => meal.status === 'ordered');
          const isDayWithoutOrder = !hasOrderedMeal;
          const orderState = manualOrderStates?.[day.date];
          const isDayUpdating = Boolean(orderState);
          const isDayLocked =
            day.meals.some(meal => meal.status === 'disabled') &&
            !day.meals.some(meal => meal.status === 'enabled');

          return (
            <Animated.View
              key={day.date + i}
              onLayout={(e) => {
                dayOffsets.current[day.date] = e.nativeEvent.layout.y;
              }}
              style={[
                styles.dayCard,
                isTargetDay && { transform: [{ scale: pulseAnim }], zIndex: 50 },
                isDayWithoutOrder && styles.dayCardWithoutOrder,
                isIgnored && styles.dayCardIgnored
              ]}
            >
              <View style={styles.dayHeader}>
                <View style={styles.dayHeaderLeft}>
                  <Calendar size={16} color={isIgnored || isDayWithoutOrder ? '#8a8a8a' : '#00cc66'} />
                  <Text style={[styles.dayTitle, (isIgnored || isDayWithoutOrder) && styles.dayTitleMuted]}>
                    {day.dayText}
                  </Text>
                </View>

                {isDayUpdating && (
                  <ActivityIndicator size="small" color="#00cc66" style={styles.manualSpinner} />
                )}

                {!isDayLocked && (
                  <TouchableOpacity
                    onPress={() => toggleDateIgnore(day.date)}
                    style={styles.algoToggle}
                  >
                    {isIgnored ? (
                      <View style={styles.algoBadgeOff}>
                        <ZapOff size={14} color="#666" />
                        <Text style={styles.algoTextOff}>Ignorovano</Text>
                      </View>
                    ) : (
                      <View style={styles.algoBadgeOn}>
                        <Zap size={14} color="#00cc66" />
                        <Text style={styles.algoTextOn}>Automat</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                )}
              </View>

              {day.meals.map((m, j) => {
                const isOrdered = m.status === 'ordered';
                const isDisabled = m.status === 'disabled';
                const isNevariSe = m.mealText.toUpperCase().includes('NEVA');
                const shortName = getShortName(m.mealText);
                const isPendingTarget = Boolean(orderState && orderState.targetMealText === m.mealText);
                const isPendingSource = Boolean(
                  orderState &&
                  orderState.sourceMealText === m.mealText &&
                  orderState.sourceMealText !== orderState.targetMealText
                );
                const isLockedOrdered = isDayLocked && isOrdered;
                const itemKey = `${day.date}-${shortName}`;

                return (
                  <TouchableOpacity
                    key={j}
                    onLayout={(e) => {
                      const mealY = e.nativeEvent.layout.y;
                      const dayY = dayOffsets.current[day.date] || 0;
                      layoutMap.current[itemKey] = dayY + mealY;
                    }}
                    style={[
                      styles.menuItem,
                      isOrdered && styles.menuItemOrdered,
                      isDisabled && styles.menuItemDisabled,
                      isLockedOrdered && styles.menuItemLockedOrdered
                    ]}
                    onPress={() => !isDayUpdating && !isDayLocked && (m.status === 'enabled' || m.status === 'ordered') && manualOrder(day.date, m)}
                    disabled={isDisabled || isNevariSe || isDayLocked || isDayUpdating}
                  >
                    <View style={styles.menuItemContent}>
                      <View style={styles.menuItemLeft}>
                        <View
                          style={[
                            styles.mealNumber,
                            isOrdered && styles.mealNumberOrdered,
                            isLockedOrdered && styles.mealNumberLockedOrdered
                          ]}
                        >
                          <Text style={styles.mealNumberText}>{j + 1}</Text>
                        </View>

                        <View style={styles.menuTextContainer}>
                          <Text
                            style={[
                              styles.menuText,
                              isOrdered && styles.menuTextOrdered,
                              isDisabled && styles.menuTextDisabled,
                              isLockedOrdered && styles.menuTextLockedOrdered
                            ]}
                          >
                            {shortName}
                          </Text>

                          {!isNevariSe && (
                            <TouchableOpacity
                              onPress={() => Alert.alert('Puvodni nazev', m.mealText)}
                              style={styles.infoIcon}
                            >
                              <Info size={16} color="#666" />
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>

                      {(isPendingTarget || isPendingSource) && (
                        <ActivityIndicator
                          size="small"
                          color={isPendingTarget ? '#00cc66' : '#666'}
                          style={styles.mealPendingSpinner}
                        />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </Animated.View>
          );
        })}

        {menuDays.length === 0 && !loading && (
          <Text style={styles.emptyText}>
            Zadna jidla k zobrazeni.
          </Text>
        )}
      </ScrollView>

      {loading && menuDays.length === 0 && (
        <View style={styles.loaderOverlay} pointerEvents="none">
          <View style={styles.loaderBadge}>
            <ActivityIndicator size="small" color="#fff" />
            <Text style={styles.loaderText}>Nacitam...</Text>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tabContent: {
    flex: 1,
    padding: 16,
  },
  loaderOverlay: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  loaderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#00cc66ee',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  loaderText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  dayCard: {
    backgroundColor: '#111',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#222',
  },
  dayCardWithoutOrder: {
    borderColor: '#2c2c2c',
    backgroundColor: '#101010',
  },
  dayCardIgnored: {
    opacity: 0.8,
    borderColor: '#444',
    backgroundColor: '#0a0a0a',
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#222',
    paddingBottom: 8,
  },
  dayHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dayTitle: {
    color: '#00cc66',
    fontSize: 16,
    fontWeight: 'bold',
  },
  dayTitleMuted: {
    color: '#8f9892',
  },
  manualSpinner: {
    marginLeft: 'auto',
  },
  algoToggle: {
    padding: 4,
  },
  algoBadgeOn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#00cc6622',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#00cc6644',
  },
  algoBadgeOff: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#333',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#444',
  },
  algoTextOn: {
    color: '#00cc66',
    fontSize: 11,
    fontWeight: 'bold',
  },
  algoTextOff: {
    color: '#666',
    fontSize: 11,
    fontWeight: 'bold',
  },
  menuItem: {
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#333',
  },
  menuItemOrdered: {
    borderColor: '#00cc66',
    backgroundColor: '#00cc6611',
  },
  menuItemLockedOrdered: {
    borderColor: '#3b6e52',
    backgroundColor: '#16251d',
  },
  menuItemDisabled: {
    opacity: 0.5,
  },
  menuItemContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  menuTextContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mealNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#333',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoIcon: {
    padding: 4,
  },
  mealNumberOrdered: {
    backgroundColor: '#00cc66',
  },
  mealNumberLockedOrdered: {
    backgroundColor: '#5a8c6d',
  },
  mealNumberText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  menuText: {
    color: '#ccc',
    fontSize: 14,
    flex: 1,
  },
  menuTextOrdered: {
    color: '#fff',
    fontWeight: '600',
  },
  menuTextLockedOrdered: {
    color: '#d7f0e0',
  },
  menuTextDisabled: {
    color: '#666',
  },
  mealPendingSpinner: {
    marginLeft: 8,
  },
  emptyText: {
    color: '#666',
    textAlign: 'center',
    marginTop: 50,
  },
});

export default React.memo(MenuTab);
