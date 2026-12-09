import { useEffect, useRef, useState } from 'react';
import { ScrollView, useWindowDimensions, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { buzz, PrimaryButton, RoundButton } from '../components/ui';
import { JellyRadio, jellyPad } from '../components/JellyRadio';
import { Sheet } from '../components/Sheet';
import { demo } from '../demo';
import { DRINK_CHOICES, DRINKS, DrinkId } from '../drinks';
import { useWater } from '../store';
import { theme, weight } from '../theme';
import { amount as formatAmount } from '../units';
import { CAPACITY, GlassPicker, STEP } from './GlassPicker';

// The picked pill keeps the same size as the others; neighbours just get a small springy nudge.
const JELLY = { swell: 0, shrink: 0, barge: 4 };
const PAD = jellyPad(108, 40, JELLY.swell, JELLY.barge);

/** Add a drink: drag on the glass to pour how much you had, pick the drink below it, tap Add. */
export function AddDrinkSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const water = useWater();
  const [drink, setDrink] = useState<DrinkId>((demo.drink as DrinkId) in DRINKS ? (demo.drink as DrinkId) : 'water');
  const startAmount = (d: DrinkId) => Math.min(Math.max(water.usual(d), STEP), CAPACITY);
  const [amount, setAmount] = useState(() => startAmount(drink));
  const scroll = useRef<ScrollViewInstance>(null);
  const scrollX = useRef(0);
  const { width } = useWindowDimensions();

  // Keep the picked drink in view in the sideways list.
  // It only scrolls when the picked pill is cut off, so the row stays still while the chip animates.
  useEffect(() => {
    const left = PAD.x + DRINK_CHOICES.indexOf(drink) * 116;
    const x = scrollX.current;
    if (left < x + 12) scroll.current?.scrollTo({ x: Math.max(0, left - 20 - PAD.x), animated: true });
    else if (left + 108 > x + width - 12) scroll.current?.scrollTo({ x: left + 108 - width + 20 + PAD.x, animated: true });
  }, [drink]); // eslint-disable-line react-hooks/exhaustive-deps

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

        <ScrollView ref={scroll} onScroll={(e) => (scrollX.current = e.nativeEvent.contentOffset.x)} scrollEventThrottle={16} horizontal showsHorizontalScrollIndicator={false} style={styles.drinksScroll} contentContainerStyle={styles.drinks}>
          <JellyRadio
            items={DRINK_CHOICES.map((id) => ({ value: id, label: DRINKS[id].name }))}
            value={drink}
            onChange={(id) => pick(id as DrinkId)}
            chipColor={theme.card}
            activeColor={theme.ink}
            textColor={theme.ink}
            activeTextColor="#fff"
            {...JELLY}
          />
        </ScrollView>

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
  // The drinks are equal-size pills (16 px padding each side) in one row that scrolls sideways; grey, the chosen one black.
  drinksScroll: { flexGrow: 0, marginTop: 16 - PAD.y, marginBottom: -PAD.y, marginHorizontal: -20 },
  drinks: { paddingLeft: 20 - PAD.x, paddingRight: 20 - PAD.x },
});
