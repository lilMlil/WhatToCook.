import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, Share, StatusBar, StyleSheet,
  Text, TextInput, View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ingredients, recipes } from './src/catalog';
import {
  amountOf, assess, availableInventory, ingredientKey, ingredientMatches, initialState, money,
  nameOf, normalized, requirementsFor, shoppingFor, validDate,
} from './src/model';

const storageKey = 'whattocook.v1';
const tabs = ['Запасы', 'Рецепты', 'Покупки', 'Данные'];
const green = '#214d36';
const ink = '#21382a';

function Button({ children, onPress, active = false, disabled = false, accessibilityLabel, role = 'button', checked }) {
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, selected: role === 'tab' ? active : undefined, checked }}
      disabled={disabled} onPress={onPress}
      style={[styles.button, active && styles.active, disabled && styles.disabled]}>
      <Text style={[styles.buttonText, active && styles.activeText]}>{children}</Text>
    </Pressable>
  );
}

function Field({ label, ...props }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput {...props} accessibilityLabel={label} style={styles.input} placeholderTextColor="#646f63" />
    </View>
  );
}

function Pantry({ inventory, update, today }) {
  const [query, setQuery] = useState('');
  const [amount, setAmount] = useState('');
  const [useBy, setUseBy] = useState('');
  const [error, setError] = useState('');
  const key = ingredientKey(query);
  const matches = ingredientMatches(query).slice(0, query.trim() ? 6 : 8);

  function add() {
    const quantity = amount.trim() ? Number(amount.trim().replace(',', '.')) : null;
    if (!query.trim()) return setError('Введите название продукта.');
    if (quantity !== null && (!Number.isFinite(quantity) || quantity <= 0)) {
      return setError('Введите количество больше нуля.');
    }
    if (useBy.trim() && !validDate(useBy.trim())) return setError('Введите дату в формате ГГГГ-ММ-ДД.');
    const item = { id: newId(), key, amount: quantity, useBy: useBy.trim() };
    update((state) => ({ ...state, inventory: [...state.inventory, item] }));
    setQuery('');
    setAmount('');
    setUseBy('');
    setError('');
  }

  function remove(item, action) {
    const event = { key: item.key, amount: item.amount, action, at: new Date().toISOString() };
    update((state) => state.inventory.some((entry) => entry.id === item.id) ? ({
      ...state, inventory: state.inventory.filter((entry) => entry.id !== item.id),
      activity: [...state.activity, event],
    }) : state);
  }

  return (
    <>
      <Heading>Что есть дома?</Heading>
      <View style={styles.card}>
        <Field label="Продукт" value={query} onChangeText={setQuery} placeholder="Например, картофель" maxLength={80} />
        <View style={styles.row}>
          {matches.map((match) => <Button key={match} active={query === nameOf(match)}
            onPress={() => setQuery(nameOf(match))}>{nameOf(match)}</Button>)}
        </View>
        <Field label={`Количество, ${ingredients[key]?.[1] ?? 'шт.'} (необязательно)`}
          value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={9} />
        <Field label="Годен до (необязательно)" placeholder="ГГГГ-ММ-ДД"
          value={useBy} onChangeText={setUseBy} maxLength={10} />
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Button active onPress={add}>Добавить в запасы</Button>
      </View>
      <Heading>Мои запасы</Heading>
      {!inventory.length && <Text style={styles.body}>Добавьте продукты, чтобы увидеть, что можно приготовить.</Text>}
      {[...inventory].sort((a, b) => (a.useBy || '9999').localeCompare(b.useBy || '9999')).map((item) => (
        <View key={item.id} style={styles.card}>
          <Text style={styles.cardTitle}>{nameOf(item.key)}</Text>
          {item.amount !== null && <Text style={styles.body}>{amountOf(item.key, item.amount)}</Text>}
          {!!item.useBy && <Text style={item.useBy < today ? styles.error : styles.body}>
            {item.useBy < today ? 'Срок истёк' : 'Годен до'} · {item.useBy}
          </Text>}
          <View style={styles.row}>
            <Button accessibilityLabel={`Использовано: ${nameOf(item.key)}`} onPress={() => remove(item, 'used')}>Использовано</Button>
            <Button accessibilityLabel={`Выброшено: ${nameOf(item.key)}`} onPress={() => remove(item, 'discarded')}>Выброшено</Button>
          </View>
        </View>
      ))}
    </>
  );
}

function Suggestions({ stock, state, update }) {
  const [minutes, setMinutes] = useState(null);
  const [servings, setServings] = useState(2);
  const [budget, setBudget] = useState('');
  const [saved, setSaved] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(5);
  const maxPrice = budget.trim() ? Number(budget.replace(',', '.')) : Infinity;
  const validBudget = !budget.trim() || (Number.isFinite(maxPrice) && maxPrice >= 0);
  const matches = recipes.map((recipe) => ({
    ...recipe, ...assess(requirementsFor(recipe, servings), stock),
  })).filter((recipe) => (!minutes || recipe.minutes <= minutes)
    && validBudget && recipe.cents <= Math.round(maxPrice * 100)
    && (!saved || state.favorites.includes(recipe.id))
    && normalized(recipe.title).includes(normalized(query)))
    .sort((a, b) => a.missing.length - b.missing.length || b.have.length - a.have.length
      || a.cents - b.cents || a.minutes - b.minutes);
  const shown = saved ? matches : matches.slice(0, limit);

  function favorite(id) {
    update((current) => {
      if (current.favorites.includes(id)) return { ...current, favorites: current.favorites.filter((item) => item !== id) };
      if (current.favorites.length >= 20) return current;
      return { ...current, favorites: [...current.favorites, id] };
    });
  }

  return (
    <>
      <Heading>Что приготовить?</Heading>
      <View style={styles.card}>
        <View style={styles.row}>
          <Button active={!saved} onPress={() => setSaved(false)}>Подборка</Button>
          <Button active={saved} onPress={() => setSaved(true)}>Избранное · {state.favorites.length}/20</Button>
        </View>
        <Field label="Поиск по названию" value={query} placeholder="Например, суп"
          onChangeText={(text) => { setQuery(text); setLimit(5); }} />
        <Text style={styles.label}>Время приготовления</Text>
        <View style={styles.row}>
          {[null, 15, 25, 35].map((limit) => <Button key={limit ?? 'all'} active={minutes === limit}
            onPress={() => setMinutes(limit)}>{limit ? `До ${limit} мин` : 'Любое'}</Button>)}
        </View>
        <Text style={styles.label}>Порции</Text>
        <View style={styles.row}>
          {[1, 2, 3, 4, 5, 6].map((count) => <Button key={count} active={count === servings}
            accessibilityLabel={`${count} порций`} onPress={() => setServings(count)}>{count}</Button>)}
        </View>
        <Field label="Бюджет на недостающее, €" placeholder="Без ограничения" value={budget}
          keyboardType="decimal-pad" onChangeText={setBudget} maxLength={9} />
        {!validBudget && <Text accessibilityRole="alert" style={styles.error}>Введите число от 0.</Text>}
      </View>
      {shown.length === 0 && <Text style={styles.body}>По этим фильтрам блюд нет.</Text>}
      {shown.map((recipe) => {
        const planned = state.meals.some((meal) => meal.id === recipe.id);
        const isFavorite = state.favorites.includes(recipe.id);
        return (
          <View key={recipe.id} style={styles.card}>
            <Text style={styles.cardTitle}>{recipe.title}</Text>
            <Text style={styles.meta}>{recipe.minutes} мин · {recipe.missing.length ? `Докупить примерно на ${money(recipe.cents)}` : 'Можно приготовить из запасов'}</Text>
            <IngredientLine label="Есть дома" items={recipe.have} empty="Нет в запасах" />
            <IngredientLine label="Докупить" items={recipe.missing} empty="Всё есть" />
            {expanded === recipe.id && <Text style={styles.body}>{recipe.instructions} Вода, соль и масло считаются базовыми запасами.</Text>}
            <View style={styles.row}>
              <Button onPress={() => setExpanded(expanded === recipe.id ? null : recipe.id)}>
                {expanded === recipe.id ? 'Скрыть рецепт' : 'Как приготовить'}
              </Button>
              <Button active={isFavorite} disabled={!isFavorite && state.favorites.length >= 20}
                onPress={() => favorite(recipe.id)}>{isFavorite ? 'Убрать из избранного' : 'В избранное'}</Button>
            </View>
            <Button active={!planned} onPress={() => update((current) => ({
              ...current, checked: {}, meals: current.meals.some((meal) => meal.id === recipe.id)
                ? current.meals.filter((meal) => meal.id !== recipe.id)
                : [...current.meals, { id: recipe.id, servings }],
            }))}>{planned ? 'Убрать из плана покупок' : 'Добавить в план покупок'}</Button>
          </View>
        );
      })}
      {!saved && shown.length < matches.length && <Button onPress={() => setLimit(limit + 5)}>Показать ещё</Button>}
    </>
  );
}

function IngredientLine({ label, items, empty }) {
  return <Text style={styles.body}><Text style={styles.label}>{label} · </Text>{items.length
    ? items.map(({ key, amount }) => `${nameOf(key)} (${amountOf(key, amount)})`).join(', ') : empty}</Text>;
}

function Shopping({ state, stock, update }) {
  const list = shoppingFor(state.meals, stock);
  const selected = list.missing.filter((item) => state.checked[item.key] === item.amount);
  const selectedKeys = new Set(selected.map((item) => item.key));

  function transfer() {
    const acquired = selected.map(({ key, amount }) => ({ key, amount, id: newId(), useBy: '' }));
    update((current) => ({
      ...current,
      inventory: [...current.inventory, ...acquired.filter(({ key, amount }) => current.checked[key] === amount)],
      checked: {},
    }));
  }

  return (
    <>
      <Heading>Список покупок</Heading>
      <View style={[styles.card, styles.summary]}>
        <Text style={styles.label}>Ориентировочная сумма</Text>
        <Text style={styles.total}>{money(list.cents)}</Text>
        <Text style={styles.body}>{state.meals.length} блюд в плане · {list.missing.length} продуктов докупить</Text>
      </View>
      {!state.meals.length && <Text style={styles.body}>Добавьте блюда из вкладки «Рецепты».</Text>}
      {!!state.meals.length && !list.missing.length && <Text style={styles.body}>Все продукты для плана уже в запасах.</Text>}
      {list.missing.map(({ key, amount, cents }) => (
        <View key={key} style={styles.card}>
          <Button role="checkbox" checked={selectedKeys.has(key)} active={selectedKeys.has(key)}
            onPress={() => update((current) => ({
              ...current, checked: { ...current.checked, [key]: selectedKeys.has(key) ? null : amount },
            }))}>{selectedKeys.has(key) ? '✓ ' : '○ '}{nameOf(key)} · {amountOf(key, amount)}</Button>
          <Text style={styles.body}>Примерно {money(cents)}</Text>
        </View>
      ))}
      {!!list.missing.length && <Button active disabled={!selected.length} onPress={transfer}>Перенести отмеченное в запасы</Button>}
      {!!state.meals.length && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Блюда в плане</Text>
          {state.meals.map((meal) => (
            <Button key={meal.id} accessibilityLabel={`Убрать из плана: ${recipes.find(({ id }) => id === meal.id).title}`}
              onPress={() => update((current) => ({ ...current, checked: {}, meals: current.meals.filter(({ id }) => id !== meal.id) }))}>
              {recipes.find(({ id }) => id === meal.id).title} · {meal.servings} порц. ×
            </Button>
          ))}
        </View>
      )}
    </>
  );
}

function DataSettings({ state, reset }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');

  async function exportData() {
    const message = JSON.stringify(state, null, 2);
    try {
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([message], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'whattocook-data.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        await Share.share({ message });
      }
    } catch {
      setError('Не удалось экспортировать данные.');
    }
  }

  return (
    <>
      <Heading>Мои данные</Heading>
      <View style={styles.card}>
        <Text style={styles.body}>Запасы, избранное, покупки и история использования хранятся на этом устройстве.</Text>
        <Button onPress={exportData}>Экспортировать данные</Button>
        {confirm ? <>
          <Text style={styles.error}>Все данные приложения на этом устройстве будут удалены.</Text>
          <View style={styles.row}>
            <Button onPress={() => { reset(); setConfirm(false); }}>Удалить все данные</Button>
            <Button onPress={() => setConfirm(false)}>Отмена</Button>
          </View>
        </> : <Button onPress={() => setConfirm(true)}>Удалить данные</Button>}
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      </View>
    </>
  );
}

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function Heading({ children }) {
  return <Text accessibilityRole="header" style={styles.heading}>{children}</Text>;
}

let writeQueue = Promise.resolve();

function Workspace() {
  const [state, setState] = useState(null);
  const [tab, setTab] = useState('Запасы');
  const [error, setError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKey).then((stored) => {
      if (active) setState(stored ? { ...initialState, ...JSON.parse(stored) } : initialState);
    }).catch(() => {
      if (active) setError('Не удалось прочитать сохранённые данные.');
    });
    return () => { active = false; };
  }, [loadAttempt]);

  useEffect(() => {
    if (!state) return;
    writeQueue = writeQueue.then(() => state === initialState
      ? AsyncStorage.removeItem(storageKey) : AsyncStorage.setItem(storageKey, JSON.stringify(state)))
      .then(() => setError(''))
      .catch(() => setError('Не удалось сохранить изменения на устройстве.'));
  }, [state]);

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const stock = availableInventory(state?.inventory ?? [], today);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.shell}>
        <View style={styles.brand}><Text style={styles.brandText}>WhatToCook</Text></View>
        <ScrollView key={tab} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          {!state ? (error ? <Button onPress={() => { setError(''); setLoadAttempt((n) => n + 1); }}>Повторить</Button>
            : <ActivityIndicator accessibilityLabel="Загрузка запасов" color={green} />)
            : tab === 'Запасы' ? <Pantry inventory={state.inventory} update={setState} today={today} />
              : tab === 'Рецепты' ? <Suggestions stock={stock} state={state} update={setState} />
                : tab === 'Покупки' ? <Shopping state={state} stock={stock} update={setState} />
                  : <DataSettings state={state} reset={() => setState(initialState)} />}
        </ScrollView>
        <View style={styles.nav} accessibilityRole="tablist">
          {tabs.map((entry) => <Button key={entry} role="tab" active={entry === tab} onPress={() => setTab(entry)}>{entry}</Button>)}
        </View>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return <SafeAreaProvider><Workspace /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f4f4e9' },
  shell: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  brand: { paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#d8dfd2' },
  brandText: { fontSize: 23, fontWeight: '800', letterSpacing: -0.8, color: green },
  content: { padding: 16, gap: 14, paddingBottom: 28 },
  heading: { fontSize: 30, fontWeight: '800', letterSpacing: -0.8, color: ink },
  card: { backgroundColor: '#fffdf7', borderWidth: 1, borderColor: '#d8dfd2', borderRadius: 20, padding: 15, gap: 10 },
  cardTitle: { fontSize: 21, fontWeight: '800', color: ink },
  body: { fontSize: 16, lineHeight: 23, color: ink },
  meta: { fontSize: 15, fontWeight: '700', color: green },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  button: { borderRadius: 14, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8,
    justifyContent: 'center', backgroundColor: '#e5ecdf' },
  active: { backgroundColor: green },
  disabled: { opacity: 0.55 },
  buttonText: { color: ink, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  activeText: { color: '#fffdf7' },
  field: { gap: 4 },
  label: { color: ink, fontSize: 15, fontWeight: '700' },
  input: { borderWidth: 1, borderColor: '#879684', borderRadius: 12, minHeight: 46,
    paddingHorizontal: 12, paddingVertical: 8, fontSize: 16, color: ink },
  error: { color: '#8a2928', fontSize: 16, lineHeight: 22 },
  summary: { backgroundColor: '#e2ebd9' },
  total: { color: green, fontSize: 34, fontWeight: '800' },
  nav: { backgroundColor: '#fffdf7', padding: 8, borderTopWidth: 1, borderColor: '#d8dfd2',
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-evenly', gap: 4 },
});
