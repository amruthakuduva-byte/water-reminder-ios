import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { buzz, PrimaryButton, RoundButton } from '../components/ui';
import { Sheet } from '../components/Sheet';
import { demo } from '../demo';
import { DRINK_CHOICES, DRINKS, DrinkId } from '../drinks';
import { useWater } from '../store';
import { theme, weight } from '../theme';
import { amount as formatAmount } from '../units';
import { CAPACITY, GlassPicker, STEP } from './GlassPicker';

/** Add a drink: drag on the glass to pour how much you had, pick the drink below it, tap Add. */
export function AddDrinkSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const water = useWater();
  const narrow = useWindowDimensions().width < 380; // smaller pills so all five fit in one row
  const [drink, setDrink] = useState<DrinkId>((demo.drink as DrinkId) in DRINKS ? (demo.drink as DrinkId) : 'water');
  const startAmount = (d: DrinkId) => Math.min(Math.max(water.usual(d), STEP), CAPACITY);
  const [amount, setAmount] = useState(() => startAmount(drink));

  // Each time the sheet opens, start from your usual amount.
  useEffect(() => {
    if (visible) setAmount(startAmount(drink));
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  function pick(d: DrinkId) {
    buzz('select');
    setDrink(d);
    setAmount(startAmount(d));
  }

  function add() {
    buzz('tap');
    water.add(drink, amount);
    onClose();
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={styles.content}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Add a drink</Text>
            <Text style={styles.subtitle}>Slide the ruler or drag the glass to set how much</Text>
          </View>
          <RoundButton icon="close" label="Close" size={36} onPress={onClose} />
        </View>

        {/* The glass takes all the room it can; the drinks sit at the bottom. */}
        <View style={{ flex: 1, marginTop: 20 }}>{visible && <GlassPicker amount={amount} onChange={setAmount} drink={drink} units={water.units} />}</View>

        <View style={[styles.drinks, narrow && { gap: 6 }]}>
          {DRINK_CHOICES.map((id) => {
            const on = id === drink;
            return (
              <Pressable
                key={id}
                onPress={() => pick(id)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[styles.drink, narrow && styles.drinkNarrow, { backgroundColor: on ? theme.ink : theme.card }]}
              >
                <Text numberOfLines={1} style={[styles.drinkName, { color: on ? '#fff' : theme.ink }]}>
                  {DRINKS[id].name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <PrimaryButton title={`Add ${formatAmount(water.units, amount)} ${DRINKS[drink].name.toLowerCase()}`} onPress={add} style={{ marginTop: 12, height: 60, borderRadius: 18 }} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: 28 },
  title: { fontSize: 24, fontWeight: weight.heavy, color: theme.ink },
  subtitle: { fontSize: 15, color: theme.grey, marginTop: 4 },
  // The drinks are pills in a row: grey, with the chosen one black. They wrap onto a second row on a narrow phone.
  drinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 16 },
  drink: { height: 40, paddingHorizontal: 12, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  drinkNarrow: { paddingHorizontal: 8 },
  drinkName: { fontSize: 14, fontWeight: weight.semibold },
});
