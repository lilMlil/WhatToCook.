import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Image, Platform, Pressable, ScrollView, Share, StatusBar, StyleSheet,
  Text, TextInput, View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { isOnWaitlist, supabase, useAccount } from './src/account';
import { useExpiryNotifications } from './src/expiryNotifications';
import { useDataSync } from './src/sync';
import { proPrices } from './src/plans';
import BarcodeCamera from './src/barcodeCamera';
import { pickAvatar } from './src/avatarImage';
import { dietaryTags } from './src/catalog';
import { createLocale, languages, matchesRecipeTitle } from './src/locale';
import {
  assess, availableInventory, cookMeal, daysToUseBy, groupShopping, hasProAccess, initialState, leftoverProducts, manualShoppingItems, monthlySpending, pantryDetails, parseLocalState, parsePositiveNumber, parseSavedObject, plannedWeek, productBarcode,
  requirementsFor, restorePosition, useSoon, visibleShopping, weekdays, weeklyBudgetPlan, weeklySummary,
} from './src/model';

const storageKey = 'whattocook.v1';
const preferencesKey = 'whattocook.preferences.v1';
const tabs = ['pantry', 'recipes', 'shopping'];
const languageFlags = { lv: '🇱🇻', en: '🇬🇧', ru: '🇷🇺', fr: '🇫🇷' };
const themeSymbols = { light: '☀︎', dark: '☾' };
const defaults = { language: 'lv', theme: 'light' };
const Appearance = createContext(null);

const palettes = {
  light: {
    canvas: '#fff3e8', surface: '#fffaf5', border: '#e9c8ad', ink: '#382218',
    accent: '#a43915', active: '#ab3814', onActive: '#fffaf5', button: '#fbe1cd',
    input: '#9b6750', placeholder: '#755847', error: '#9b2524', summary: '#ffdcc0',
  },
  dark: {
    canvas: '#21150f', surface: '#302018', border: '#654634', ink: '#fff0e4',
    accent: '#ffad75', active: '#ff9a57', onActive: '#32190d', button: '#503324',
    input: '#ab785c', placeholder: '#d3ac95', error: '#ffabab', summary: '#48291a',
  },
};

function Button({ children, onPress, active = false, disabled = false, accessibilityLabel, role = 'button', checked, expanded }) {
  const { styles } = useContext(Appearance);
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={accessibilityLabel}
      aria-selected={role === 'tab' ? active : undefined} aria-checked={checked} aria-expanded={expanded}
      disabled={disabled} onPress={onPress}
      style={[styles.button, active && styles.active, disabled && styles.disabled]}>
      <Text style={[styles.buttonText, active && styles.activeText]}>{children}</Text>
    </Pressable>
  );
}

function Field({ label, ...props }) {
  const { styles, palette } = useContext(Appearance);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput {...props} accessibilityLabel={label} style={styles.input} placeholderTextColor={palette.placeholder} />
    </View>
  );
}

const quickProducts = ['egg', 'potato', 'onion', 'rice', 'pasta', 'bread', 'tomato', 'carrot', 'cheese', 'milk', 'chicken', 'peas'];

function PantryItemEdit({ item, update, close }) {
  const { styles, t, unitOf } = useContext(Appearance);
  const [amount, setAmount] = useState(item.amount == null ? '' : String(item.amount));
  const [useBy, setUseBy] = useState(item.useBy ?? '');
  const [error, setError] = useState('');

  function save() {
    const { error, ...details } = pantryDetails(amount, useBy);
    if (error) return setError(error);
    update((current) => ({
      ...current, inventory: current.inventory.map((entry) => entry.id === item.id ? { ...entry, ...details } : entry),
    }));
    close();
  }

  return (
    <>
      <Field label={t('quantity', unitOf(item.key))} value={amount} onChangeText={setAmount}
        keyboardType="decimal-pad" maxLength={9} />
      <Field label={t('useByField')} placeholder={t('dateFormat')} value={useBy}
        onChangeText={setUseBy} maxLength={10} />
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{t(error, t('dateFormat'))}</Text>}
      <View style={styles.row}>
        <Button active onPress={save}>{t('save')}</Button>
        <Button onPress={close}>{t('cancel')}</Button>
      </View>
    </>
  );
}

function BarcodeEntry({ onCode, onClose, cameraAllowed, startCamera }) {
  const { styles, t } = useContext(Appearance);
  const [camera, setCamera] = useState(startCamera);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  const cameraError = useCallback((key) => {
    setError(key);
    setCamera(false);
  }, []);

  const accept = useCallback((input) => {
    setCamera(false);
    const code = productBarcode(input);
    if (!code) {
      setValue(input);
      setError('barcodeInvalid');
      return;
    }
    onCode(code);
  }, [onCode]);

  return (
    <View style={styles.card}>
      {camera && cameraAllowed && <>
        <Text style={styles.body}>{t('barcodeAim')}</Text>
        <BarcodeCamera onScan={accept} onError={cameraError} style={styles.barcodePreview} />
      </>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
      <Field label={t('barcodeField')} value={value} onFocus={() => setCamera(false)}
        onChangeText={setValue} autoComplete="off" keyboardType="number-pad" maxLength={22} />
      <View style={styles.row}>
        <Button active disabled={!value.trim()} onPress={() => accept(value)}>{t('barcodeUse')}</Button>
        {!camera && cameraAllowed && <Button onPress={() => { setCamera(true); setError(''); }}>{t('scanBarcode')}</Button>}
        <Button onPress={onClose}>{t('cancel')}</Button>
      </View>
    </View>
  );
}

function Pantry({ inventory, stock, activity, device, update, today, alerts, openAlerts, openLeftovers, leftoverKeys, reminders, toggleReminders, offerUndo, cameraAllowed }) {
  const { styles, t, nameOf, amountOf, ingredientKey, ingredientMatches, unitOf, recipes } = useContext(Appearance);
  const [query, setQuery] = useState('');
  const [amount, setAmount] = useState('');
  const [useBy, setUseBy] = useState('');
  const [error, setError] = useState('');
  const [barcodeEntry, setBarcodeEntry] = useState(null);
  const [barcode, setBarcode] = useState(null);
  const remembered = barcode ? device.barcodeNames[barcode] : null;
  const acceptBarcode = useCallback((code) => {
    const product = device.barcodeNames[code];
    setBarcode(code);
    setBarcodeEntry(null);
    setQuery(product ? product.key.startsWith('custom:') ? product.name : nameOf(product.key) : '');
    setError('');
  }, [device.barcodeNames, nameOf]);

  useEffect(() => {
    if (!cameraAllowed) setBarcodeEntry(null);
  }, [cameraAllowed]);

  const usage = new Map();
  for (const entry of activity) {
    if (entry.action === 'used' && entry.key && !entry.key.startsWith('custom:')) {
      usage.set(entry.key, (usage.get(entry.key) ?? 0) + 1);
    }
  }
  const quick = [...new Set([...quickProducts, ...usage.keys()])]
    .sort((a, b) => (usage.get(b) ?? 0) - (usage.get(a) ?? 0)).slice(0, 12);

  const [editing, setEditing] = useState(null);
  const key = ingredientKey(query);
  const matches = query.trim() ? ingredientMatches(query).slice(0, 6) : quick;

  function setStaples(staples) {
    update((current) => ({ ...current, device: { ...current.device, staples } }));
  }

  function toggleLeftover(id) {
    update((current) => {
      const marked = current.device.leftovers;
      const leftovers = marked.includes(id) ? marked.filter((entry) => entry !== id) : [...marked, id];
      return { ...current, device: { ...current.device, leftovers } };
    });
  }

  const expiringKeys = new Set(alerts.filter(({ useBy }) => useBy >= today).map(({ key }) => key));
  const expiringRecipes = expiringKeys.size ? recipes.map((recipe) => {
    const requirements = requirementsFor(recipe, 2);
    const expiring = Object.keys(requirements).filter((key) => expiringKeys.has(key) && stock[key] > 0);
    return { recipe, expiring, missing: assess(requirements, stock).missing.length };
  }).filter(({ expiring }) => expiring.length)
    .sort((a, b) => b.expiring.length - a.expiring.length || a.missing - b.missing || a.recipe.minutes - b.recipe.minutes)
    .slice(0, 3) : [];

  const soon = alerts.filter(({ useBy }) => useBy >= today).length;
  const expired = alerts.length - soon;
  const quickStart = !device.quickStartSkipped && inventory.length < 3 && (device.quickStartStarted || (inventory.length === 0 && activity.length === 0));
  const alertSummary = soon && expired ? t('expiryBoth', soon, expired)
    : soon ? t('expirySummary', soon) : t('expiryOnlyExpired', expired);

  function add() {
    if (!query.trim()) return setError('productError');
    const { error, ...details } = pantryDetails(amount, useBy);
    if (error) return setError(error);
    const item = { id: newId(), key, ...details };
    update((state) => {
      const inventory = [...state.inventory, item];
      let device = state.device;
      if (quickStart) device = { ...device, quickStartStarted: true, quickStartSkipped: inventory.length >= 3 };
      if (barcode) device = { ...device, barcodeNames: {
        ...device.barcodeNames, [barcode]: { key, name: query.trim() },
      } };
      return { ...state, inventory, device };
    });
    setQuery('');
    setBarcode(null);
    setAmount('');
    setUseBy('');
    setError('');
  }

  function remove(item, action) {
    const event = { id: newId(), key: item.key, amount: item.amount, action, at: new Date().toISOString() };
    const index = inventory.findIndex(({ id }) => id === item.id);
    const marked = device.leftovers.includes(item.id);
    update((state) => state.inventory.some((entry) => entry.id === item.id) ? ({
      ...state, inventory: state.inventory.filter((entry) => entry.id !== item.id),
      activity: [...state.activity, event],
      device: { ...state.device, leftovers: state.device.leftovers.filter((id) => id !== item.id) },
    }) : state);
    offerUndo((state) => {
      if (!state.activity.some(({ id }) => id === event.id)) return state;
      return {
        ...state,
        inventory: restorePosition(state.inventory, item, index),
        activity: state.activity.filter(({ id }) => id !== event.id),
        device: marked ? { ...state.device, leftovers: [...new Set([...state.device.leftovers, item.id])] } : state.device,
      };
    });
  }

  return (
    <>
      <Heading>{t('atHome')}</Heading>
      {quickStart && <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('quickStartTitle')}</Text>
        <Text style={styles.body}>{t('emptyPantryHint')}</Text>
        <View style={styles.row}>
          <Button onPress={() => update((current) => ({
            ...current, device: { ...current.device, quickStartSkipped: true },
          }))}>{t('skipQuickStart')}</Button>
        </View>
      </View>}
      <View style={styles.card}>
        <Field label={t('product')} value={query} onChangeText={setQuery} placeholder={t('exampleProduct')} maxLength={80} />
        <View style={styles.row}>
          <Button onPress={() => setBarcodeEntry('camera')}>{t('scanBarcode')}</Button>
          <Button onPress={() => setBarcodeEntry('manual')}>{t('enterBarcode')}</Button>
        </View>
        {barcodeEntry && <BarcodeEntry key={barcodeEntry} startCamera={barcodeEntry === 'camera'}
          onCode={acceptBarcode} onClose={() => setBarcodeEntry(null)} cameraAllowed={cameraAllowed} />}
        {barcode && <View style={styles.row}>
          <Text accessibilityLiveRegion="polite" style={styles.body}>{t(remembered ? 'barcodeRemembered' : 'barcodeNew')}</Text>
          <Button onPress={() => setBarcode(null)}>{t('barcodeClear')}</Button>
        </View>}
        <View style={styles.row}>
          {matches.map((match) => <Button key={match} active={query === nameOf(match)}
            onPress={() => setQuery(nameOf(match))}>{nameOf(match)}</Button>)}
        </View>
        <Field label={t('quantity', unitOf(key))}
          value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={9} />
        <Field label={t('useByField')} placeholder={t('dateFormat')}
          value={useBy} onChangeText={setUseBy} maxLength={10} />
        {error ? <Text accessibilityRole="alert" style={styles.error}>{t(error, t('dateFormat'))}</Text> : null}
        <Button active onPress={add}>{t('add')}</Button>
      </View>
      <Heading>{t('myPantry')}</Heading>
      {!!alerts.length && <Button active onPress={openAlerts}>{alertSummary}</Button>}
      {!!expiringRecipes.length && <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>{t('expiryRecipeSuggestions')}</Text>
        {expiringRecipes.map(({ recipe, expiring }) => <View key={recipe.id}>
          <Text style={styles.label}>{recipe.title}</Text>
          <Text style={styles.body}>{expiring.map(nameOf).join(', ')}</Text>
        </View>)}
      </View>}
      {reminders.supported && <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('expiryReminderTitle')}</Text>
        <Text style={styles.body}>{t('expiryReminderHint')}</Text>
        <Button role="checkbox" checked={device.expiryReminders} active={device.expiryReminders}
          disabled={reminders.busy} onPress={toggleReminders}>{t('expiryReminderToggle')}</Button>
        {!!reminders.error && <Text accessibilityRole="alert" style={styles.error}>{t(reminders.error)}</Text>}
      </View>}
      {!!leftoverKeys.size && <Button onPress={openLeftovers}>{t('recipesWithLeftovers')}</Button>}
      {!inventory.length && <Text style={styles.body}>{t('emptyPantry')}</Text>}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('stapleList')}</Text>
        <View style={styles.row}>
          <Button disabled={['salt', 'oil', 'sugar'].every((product) => device.staples.includes(product))}
            onPress={() => setStaples([...new Set([...device.staples, 'salt', 'oil', 'sugar'])])}>{t('addStaples')}</Button>
          {device.staples.map((product) => <Button key={product} active role="checkbox" checked
            accessibilityLabel={t('stapleItem', nameOf(product))}
            onPress={() => setStaples(device.staples.filter((entry) => entry !== product))}>{nameOf(product)}</Button>)}
        </View>
      </View>
      {[...inventory].sort((a, b) => (a.useBy || '9999').localeCompare(b.useBy || '9999')).map((item) => {
        const days = item.useBy ? daysToUseBy(item.useBy, today) : Infinity;
        const staple = device.staples.includes(item.key);
        const leftover = device.leftovers.includes(item.id);
        return (
          <View key={item.id} style={styles.card}>
            <Text style={styles.cardTitle}>{nameOf(item.key)}</Text>
            {item.amount !== null && <Text style={styles.body}>{amountOf(item.key, item.amount)}</Text>}
            {!!item.useBy && (days <= 3
              ? <View style={styles.expiryBadge}>
                <Text style={days < 0 ? styles.error : styles.meta}>{t(
                  days < -1 ? 'expiryPast' : days === -1 ? 'expiryYesterday'
                  : days === 0 ? 'expiryToday' : days === 1 ? 'expiryTomorrow' : 'expiryDays',
                  Math.abs(days),
                )}</Text>
              </View>
              : <Text style={styles.body}>{t('useBy')} · {item.useBy}</Text>)}
            {editing === item.id ? <PantryItemEdit item={item} update={update} close={() => setEditing(null)} />
              : <View style={styles.row}>
                <Button role="checkbox" checked={staple} active={staple} accessibilityLabel={t('stapleItem', nameOf(item.key))}
                  onPress={() => setStaples(staple ? device.staples.filter((entry) => entry !== item.key) : [...device.staples, item.key])}>
                  {t('alwaysHave')}
                </Button>
                <Button role="checkbox" checked={leftover} active={leftover}
                  accessibilityLabel={t('leftoverItem', nameOf(item.key))} onPress={() => toggleLeftover(item.id)}>
                  {t('leftovers')}
                </Button>
                <Button accessibilityLabel={t('editItem', nameOf(item.key))} onPress={() => setEditing(item.id)}>{t('edit')}</Button>
                <Button accessibilityLabel={`${t('used')} · ${nameOf(item.key)}`} onPress={() => remove(item, 'used')}>{t('used')}</Button>
                <Button accessibilityLabel={`${t('discarded')} · ${nameOf(item.key)}`} onPress={() => remove(item, 'discarded')}>{t('discarded')}</Button>
              </View>}
          </View>
        );
      })}
    </>
  );
}

function Suggestions({ stock, state, update, initialSaved, initialUrgent, initialLeftovers, leftoverKeys, alertKeys, soonKeys, removeMeal }) {
  const { styles, t, money, recipes } = useContext(Appearance);
  const [minutes, setMinutes] = useState(null);
  const [servings, setServings] = useState(2);
  const [budget, setBudget] = useState('');
  const [saved, setSaved] = useState(initialSaved);
  const [onlyHave, setOnlyHave] = useState(false);
  const [urgent, setUrgent] = useState(initialUrgent);
  const [onlyLeftovers, setOnlyLeftovers] = useState(initialLeftovers);
  const [fewMissing, setFewMissing] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [diet, setDiet] = useState([]);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(5);
  const maxPrice = budget.trim() ? Number(budget.replace(',', '.')) : Infinity;
  const validBudget = !budget.trim() || (Number.isFinite(maxPrice) && maxPrice >= 0);
  const matches = recipes.map((recipe) => ({
    ...recipe, ...assess(requirementsFor(recipe, servings), stock, state.prices),
  })).filter((recipe) => (!minutes || recipe.minutes <= minutes)
    && validBudget && recipe.cents <= Math.round(maxPrice * 100)
    && (!saved || state.favorites.includes(recipe.id))
    && (!onlyHave || recipe.missing.length === 0)
    && (!onlyLeftovers || recipe.have.some(({ key }) => leftoverKeys.has(key)))
    && (!urgent || Object.keys(recipe.requirements).some((key) => alertKeys.has(key)))
    && diet.every((tag) => recipe.tags.includes(tag))
    && matchesRecipeTitle(recipe.title, query))
    .sort((a, b) => (fewMissing ? Number(b.missing.length >= 1 && b.missing.length <= 2)
      - Number(a.missing.length >= 1 && a.missing.length <= 2) : 0)
      || b.have.filter(({ key }) => soonKeys.has(key)).length - a.have.filter(({ key }) => soonKeys.has(key)).length
      || a.missing.length - b.missing.length || b.have.length - a.have.length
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
      <Heading>{t('cook')}</Heading>
      <View style={styles.card}>
        <Field label={t('search')} value={query} placeholder={t('exampleRecipe')}
          returnKeyType="search" onChangeText={(text) => { setQuery(text); setLimit(5); }} />
        {!!query && <View style={styles.row}>
          <Button onPress={() => { setQuery(''); setLimit(5); }}>{t('clearRecipeSearch')}</Button>
        </View>}
      </View>
      <View style={styles.card}>
        <View style={styles.row}>
          <Button active={!saved} onPress={() => setSaved(false)}>{t('suggestions')}</Button>
          <Button active={saved} onPress={() => setSaved(true)}>{t('favorites')} · {state.favorites.length}/20</Button>
        </View>
        <Text style={styles.label}>{t('dietaryFilters')}</Text>
        <View style={styles.row}>
          {dietaryTags.map((tag) => <Button key={tag} role="checkbox" checked={diet.includes(tag)} active={diet.includes(tag)}
            onPress={() => {
              setDiet((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]);
              setLimit(5);
            }}>{t(`diet_${tag}`)}</Button>)}
        </View>
        <Text style={styles.body}>{t('dietaryTagsHint')}</Text>
        <Text style={styles.label}>{t('cookTime')}</Text>
        <View style={styles.row}>
          {[null, 15, 25, 35].map((limit) => <Button key={limit ?? 'all'} active={minutes === limit}
            onPress={() => setMinutes(limit)}>{limit ? t('upTo', limit) : t('anyTime')}</Button>)}
        </View>
        <Text style={styles.label}>{t('servings')}</Text>
        <View style={styles.row}>
          {[1, 2, 3, 4, 5, 6].map((count) => <Button key={count} active={count === servings}
            accessibilityLabel={t('servingCount', count)} onPress={() => setServings(count)}>{count}</Button>)}
        </View>
        <Field label={t('budget')} placeholder={t('unlimited')} value={budget}
          keyboardType="decimal-pad" onChangeText={setBudget} maxLength={9} />
        <Button role="checkbox" checked={onlyHave} active={onlyHave}
          onPress={() => { setOnlyHave((value) => !value); setLimit(5); }}>{t('onlyHave')}</Button>
        <View style={styles.row}>
          <Button role="checkbox" checked={urgent} active={urgent} disabled={!alertKeys.size}
            onPress={() => { setUrgent((value) => !value); setLimit(5); }}>{t('useFirst')}</Button>
          <Button role="checkbox" checked={onlyLeftovers} active={onlyLeftovers} disabled={!leftoverKeys.size && !onlyLeftovers}
            onPress={() => { setOnlyLeftovers((value) => !value); setLimit(5); }}>{t('recipesWithLeftovers')}</Button>
          <Button role="checkbox" checked={fewMissing} active={fewMissing}
            onPress={() => { setFewMissing((value) => !value); setLimit(5); }}>{t('fewMissing')}</Button>
        </View>
        {!validBudget && <Text accessibilityRole="alert" style={styles.error}>{t('budgetError')}</Text>}
      </View>
      {shown.length === 0 && <Text style={styles.body}>{t('noRecipes')}</Text>}
      {shown.map((recipe) => {
        const planned = state.meals.some((meal) => meal.id === recipe.id);
        const isFavorite = state.favorites.includes(recipe.id);
        return (
          <View key={recipe.id} style={styles.card}>
            <Text style={styles.cardTitle}>{recipe.title}</Text>
            <View style={styles.row}>
              {recipe.tags.map((tag) => <View key={tag} style={styles.expiryBadge}>
                <Text style={styles.meta}>{t(`diet_${tag}`)}</Text>
              </View>)}
            </View>
            <Text style={styles.meta}>{t('minutes', recipe.minutes)} · {recipe.missing.length ? t('buyCost', money(recipe.cents)) : t('canCook')}</Text>
            <IngredientLine label={t('have')} items={recipe.have} empty={t('none')} />
            <IngredientLine label={t('toBuy')} items={recipe.missing} empty={t('haveAll')} />
            {expanded === recipe.id && <Text style={styles.body}>{recipe.instructions} {t('staples')}</Text>}
            <View style={styles.row}>
              <Button onPress={() => setExpanded(expanded === recipe.id ? null : recipe.id)}>
                {expanded === recipe.id ? t('hideRecipe') : t('showRecipe')}
              </Button>
              <Button active={isFavorite} disabled={!isFavorite && state.favorites.length >= 20}
                onPress={() => favorite(recipe.id)}>{isFavorite ? t('unFavorite') : t('favorite')}</Button>
            </View>
            <Button active={!planned} onPress={() => {
              if (planned) return removeMeal(recipe.id);
              update((current) => current.meals.some(({ id }) => id === recipe.id) ? current : ({
                ...current, checked: {}, meals: [...current.meals, { id: recipe.id, servings }],
                device: { ...current.device, hiddenShopping: current.device.hiddenShopping
                  .filter((key) => !Object.hasOwn(recipe.requirements, key)) },
              }));
            }}>{planned ? t('unPlan') : t(recipe.missing.length ? 'addMissing' : 'plan')}</Button>
          </View>
        );
      })}
      {!saved && shown.length < matches.length && <Button onPress={() => setLimit(limit + 5)}>{t('more')}</Button>}
    </>
  );
}

function IngredientLine({ label, items, empty }) {
  const { styles, nameOf, amountOf } = useContext(Appearance);
  return <Text style={styles.body}><Text style={styles.label}>{label} · </Text>{items.length
    ? items.map(({ key, amount }) => `${nameOf(key)} (${amountOf(key, amount)})`).join(', ') : empty}</Text>;
}

function OwnPriceEditor({ product, price, update, close }) {
  const { styles, t, unitOf } = useContext(Appearance);
  const [value, setValue] = useState(price == null ? '' : String(price));
  const [invalid, setInvalid] = useState(false);

  function save() {
    const price = parsePositiveNumber(value);
    if (value.trim() && price === null) return setInvalid(true);
    update((current) => {
      const prices = { ...current.prices };
      if (price === null) delete prices[product];
      else prices[product] = price;
      return { ...current, prices };
    });
    close();
  }

  return (
    <>
      <Field label={t('ownPriceUnit', unitOf(product))} placeholder={t('ownPricePlaceholder')}
        value={value} onChangeText={setValue} keyboardType="decimal-pad" maxLength={14} />
      {invalid && <Text accessibilityRole="alert" style={styles.error}>{t('ownPriceError')}</Text>}
      <View style={styles.row}>
        <Button active onPress={save}>{t('save')}</Button>
        <Button onPress={close}>{t('cancel')}</Button>
      </View>
    </>
  );
}

function Shopping({ state, stock, update, openWeek, offerUndo }) {
  const { styles, t, money, nameOf, amountOf, ingredientKey, unitOf } = useContext(Appearance);
  const [editingPrice, setEditingPrice] = useState(null);
  const [shareText, setShareText] = useState('');
  const [copied, setCopied] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [manualError, setManualError] = useState('');
  const manualKey = ingredientKey(manualName);
  const list = visibleShopping(state.meals, stock, state.prices, state.device.hiddenShopping);
  const manual = manualShoppingItems(state.device.manualShopping, state.prices);
  const itemCount = list.missing.length + manual.length;
  const total = list.cents + manual.reduce((sum, item) => sum + (item.cents ?? 0), 0);
  const departments = groupShopping([...list.missing, ...manual]);
  const selected = list.missing.filter((item) => state.checked[item.key] === item.amount);
  const selectedKeys = new Set(selected.map((item) => item.key));

  function addManual() {
    if (!manualName.trim()) return setManualError('productError');
    const amount = parsePositiveNumber(manualAmount);
    if (amount === null) return setManualError('quantityError');
    const item = { id: newId(), key: manualKey, name: manualName.trim(), amount };
    update((current) => ({
      ...current, device: { ...current.device, manualShopping: [...current.device.manualShopping, item] },
    }));
    setManualName('');
    setManualAmount('');
    setManualError('');
  }

  function removeManual(id) {
    const index = state.device.manualShopping.findIndex((item) => item.id === id);
    const item = state.device.manualShopping[index];
    if (!item) return;
    update((current) => ({
      ...current, device: { ...current.device, manualShopping: current.device.manualShopping.filter((entry) => entry.id !== id) },
    }));
    offerUndo((current) => ({
      ...current, device: { ...current.device, manualShopping: restorePosition(current.device.manualShopping, item, index) },
    }));
  }

  function removeProduct(key) {
    const checked = state.checked[key];
    update((current) => ({
      ...current, device: { ...current.device, hiddenShopping: [...new Set([...current.device.hiddenShopping, key])] },
    }));
    offerUndo((current) => ({
      ...current,
      checked: checked == null ? current.checked : { ...current.checked, [key]: checked },
      device: { ...current.device, hiddenShopping: current.device.hiddenShopping.filter((entry) => entry !== key) },
    }));
  }

  function shoppingText() {
    return [t('shoppingList'), ...departments.map(([section, items]) => [
      t(`department_${section}`),
      ...items.map((item) => {
        const mark = !item.manual && selectedKeys.has(item.key) ? '[x]' : '[ ]';
        const price = item.cents == null ? t('manualShoppingNoPrice') : t('estimate', money(item.cents));
        return `${mark} ${item.name ?? nameOf(item.key)} ${amountOf(item.key, item.amount)} · ${price}`;
      }),
    ].join('\n')), `${t('estimatedTotal')}: ${money(total)}`].join('\n\n');
  }

  async function copyList() {
    const message = shoppingText();
    setCopied(false);
    try {
      await navigator.clipboard.writeText(message);
      setShareText('');
      setCopied(true);
    } catch {
      setShareText(message);
    }
  }

  async function shareList() {
    const message = shoppingText();
    try {
      if (Platform.OS !== 'web') await Share.share({ message });
      else if (typeof navigator.share === 'function') await navigator.share({ text: message });
      else await copyList();
    } catch (error) {
      if (error?.name !== 'AbortError') setShareText(message);
    }
  }

  function transfer() {
    const month = localMonth(new Date());
    const acquired = selected.map(({ key, amount, cents }) => ({
      item: { key, amount, id: newId(), useBy: '' },
      purchase: { key, cents, month },
    }));
    update((current) => {
      const moved = acquired.filter(({ item }) => !current.device.hiddenShopping.includes(item.key)
        && current.checked[item.key] === item.amount);
      return {
        ...current,
        inventory: [...current.inventory, ...moved.map(({ item }) => item)],
        purchases: [...current.purchases, ...moved.map(({ purchase }) => purchase)],
        checked: {},
      };
    });
  }

  return (
    <>
      <Heading>{t('shoppingList')}</Heading>
      <Button onPress={openWeek}>{t('weeklyPlan')}</Button>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('manualShoppingTitle')}</Text>
        <Field label={t('product')} value={manualName} onChangeText={setManualName} maxLength={80} />
        <Field label={t('manualShoppingAmount', unitOf(manualKey))} value={manualAmount}
          onChangeText={setManualAmount} keyboardType="decimal-pad" maxLength={9} />
        {!!manualError && <Text accessibilityRole="alert" style={styles.error}>{t(manualError)}</Text>}
        <Button onPress={addManual}>{t('manualShoppingAdd')}</Button>
      </View>
      <View style={[styles.card, styles.summary]}>
        <Text style={styles.label}>{t('estimatedTotal')}</Text>
        <Text style={styles.total}>{money(total)}</Text>
        <Text style={styles.body}>{t('shoppingSummary', state.meals.length, itemCount)}</Text>
      </View>
      {!state.meals.length && !itemCount && <Text style={styles.body}>{t('noPlan')}</Text>}
      {!!state.meals.length && !itemCount && !list.missing.length && <Text style={styles.body}>
        {t(state.device.hiddenShopping.length ? 'shoppingHiddenEmpty' : 'noShopping')}
      </Text>}
      {!!itemCount && <View style={styles.row}>
        <Button onPress={shareList}>{t('shareList')}</Button>
        {Platform.OS === 'web' && <Button onPress={copyList}>{t('copyShoppingList')}</Button>}
      </View>}
      {!!itemCount && copied && <Text accessibilityLiveRegion="polite" style={styles.body}>{t('shoppingListCopied')}</Text>}
      {!!shareText && <View style={styles.card}>
        <Text style={styles.body}>{t('shareCopyHint')}</Text>
        <Text selectable style={styles.body}>{shareText}</Text>
        <Button onPress={() => setShareText('')}>{t('close')}</Button>
      </View>}
      {departments.map(([section, items]) => (
        <View key={section} style={styles.department}>
          <Text accessibilityRole="header" style={styles.cardTitle}>{t(`department_${section}`)}</Text>
          {items.map(({ key, amount, cents, manual, id, name }) => manual ? (
            <View key={id} style={styles.card}>
              <Text style={styles.label}>{name} · {amountOf(key, amount)}</Text>
              <Text style={styles.body}>{cents === null ? t('manualShoppingNoPrice') : t('estimate', money(cents))}</Text>
              <View style={styles.row}>
                <Button accessibilityLabel={t('removeShoppingItem', name)}
                  onPress={() => removeManual(id)}>{t('removeItem')}</Button>
              </View>
            </View>
          ) : (
            <View key={key} style={styles.card}>
              <Button role="checkbox" checked={selectedKeys.has(key)} active={selectedKeys.has(key)}
                onPress={() => update((current) => ({
                  ...current, checked: { ...current.checked, [key]: selectedKeys.has(key) ? null : amount },
                }))}>{selectedKeys.has(key) ? '✓ ' : '○ '}{nameOf(key)} · {amountOf(key, amount)}</Button>
              <Text style={styles.body}>{t('estimate', money(cents))}</Text>
              {state.prices[key] != null && <Text style={styles.meta}>{t('ownPriceNote')}</Text>}
              {editingPrice === key
                ? <OwnPriceEditor product={key} price={state.prices[key]} update={update} close={() => setEditingPrice(null)} />
                : <View style={styles.row}>
                  <Button accessibilityLabel={t('setOwnPriceFor', nameOf(key))}
                    onPress={() => setEditingPrice(key)}>{t('setOwnPrice')}</Button>
                  <Button accessibilityLabel={t('removeShoppingItem', nameOf(key))}
                    onPress={() => removeProduct(key)}>{t('removeItem')}</Button>
                </View>}
            </View>
          ))}
        </View>
      ))}
      {!!list.missing.length && <Button active disabled={!selected.length} onPress={transfer}>{t('transfer')}</Button>}
    </>
  );
}

function WeeklyPlan({ meals, update, removeMeal, today, openRecipes, close }) {
  const { styles, t, recipes, weekdayOf } = useContext(Appearance);
  const [editing, setEditing] = useState(null);
  const [lastCooked, setLastCooked] = useState('');
  const todayIndex = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const labelFor = (day) => day === null ? t('noMealDay') : weekdayOf(day);

  function assignDay(id, day) {
    update((current) => ({
      ...current, meals: current.meals.map((meal) => meal.id === id ? { ...meal, day } : meal),
    }));
    setEditing(null);
  }

  return <>
    <Heading>{t('weeklyPlan')}</Heading>
    <View style={styles.row}>
      <Button onPress={close}>{t('shoppingList')}</Button>
      <Button onPress={openRecipes}>{t('recipes')}</Button>
    </View>
    {!!lastCooked && <Text accessibilityLiveRegion="polite" style={styles.body}>{t('cookedDone', lastCooked)}</Text>}
    {!meals.length && <Text style={styles.body}>{t('noPlan')}</Text>}
    {plannedWeek(meals).map(({ day, meals: entries }) => (day !== null || entries.length > 0) && (
      <View key={day ?? 'unscheduled'} style={[styles.card, day === todayIndex && styles.summary]}>
        <Text accessibilityRole="header" style={styles.cardTitle}>{labelFor(day)}</Text>
        {!entries.length && <Text style={styles.body}>{t('dayEmpty')}</Text>}
        {entries.map((meal) => {
          const recipe = recipes.find(({ id }) => id === meal.id);
          if (!recipe) return null;
          return <View key={meal.id} style={styles.department}>
            <Text style={styles.label}>{recipe.title} · {t('servingCount', meal.servings)}</Text>
            <View style={styles.row}>
              <Button onPress={() => setEditing(editing === meal.id ? null : meal.id)} expanded={editing === meal.id}
                accessibilityLabel={t('chooseMealDayFor', recipe.title)}>{t('chooseMealDay')}</Button>
              <Button active accessibilityLabel={t('cookedMeal', recipe.title)} onPress={() => {
                const now = new Date();
                update((current) => cookMeal(current, meal, now, today));
                setLastCooked(recipe.title);
              }}>{t('cooked')}</Button>
              <Button accessibilityLabel={t('removeMeal', recipe.title)}
                onPress={() => removeMeal(meal.id)}>{t('removePlannedMeal')}</Button>
            </View>
            {editing === meal.id && <View style={styles.row}>
              {[...weekdays, null].map((option) => <Button key={option ?? 'none'}
                active={(meal.day ?? null) === option} onPress={() => assignDay(meal.id, option)}>{labelFor(option)}</Button>)}
            </View>}
          </View>;
        })}
      </View>
    ))}
  </>;
}

function AuthForm({ initialName, startSigningUp = true }) {
  const { styles, t } = useContext(Appearance);
  const [signingUp, setSigningUp] = useState(startSigningUp);
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit() {
    if (!supabase) return;
    setMessage('');
    setError('');
    if ((signingUp && !name.trim()) || !email.trim() || !password) return setError('accountFields');
    if (!/^\S+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('accountEmailError');
    if (signingUp && password.length < 6) return setError('accountPasswordError');
    setBusy(true);
    try {
      const credentials = { email: email.trim(), password };
      const { data, error: failure } = signingUp
        ? await supabase.auth.signUp({ ...credentials, options: { data: { name: name.trim() },
          emailRedirectTo: Platform.OS === 'web' ? window.location.origin + window.location.pathname : undefined } })
        : await supabase.auth.signInWithPassword(credentials);
      if (failure) {
        setError({
          invalid_credentials: 'accountCredentialsError', email_not_confirmed: 'accountCheckEmail',
          weak_password: 'accountPasswordError', user_already_exists: 'accountExists',
          over_email_send_rate_limit: 'accountRateLimit', over_request_rate_limit: 'accountRateLimit',
        }[failure.code] ?? 'accountError');
      } else {
        setPassword('');
        if (signingUp && !data.session) setMessage('accountCheckEmail');
      }
    } catch {
      setError('accountError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      {!supabase && <Text style={styles.body}>{t('accountsUnavailable')}</Text>}
      <Text accessibilityRole="header" style={styles.cardTitle}>{t(signingUp ? 'signUp' : 'signIn')}</Text>
      {signingUp && <Field label={t('yourName')} value={name} onChangeText={setName}
        editable={!busy} maxLength={40} autoComplete="name" />}
      <Field label={t('email')} value={email} onChangeText={setEmail} editable={!busy}
        keyboardType="email-address" autoComplete="email" autoCapitalize="none" />
      <Field label={t('password')} value={password} onChangeText={setPassword} editable={!busy}
        autoComplete={signingUp ? 'new-password' : 'current-password'} secureTextEntry />
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.body}>{t(message)}</Text>}
      <Button active disabled={busy || !supabase} onPress={submit}>{t(signingUp ? 'signUp' : 'signIn')}</Button>
      <Button disabled={busy} onPress={() => {
        setSigningUp((value) => !value);
        setError('');
        setMessage('');
        setPassword('');
      }}>{t(signingUp ? 'switchToSignIn' : 'switchToSignUp')}</Button>
    </View>
  );
}

function PersonIcon({ large = false }) {
  const { styles } = useContext(Appearance);
  return <View aria-hidden style={[styles.person, large && styles.personLarge]}>
    <View style={styles.personHead} /><View style={styles.personBody} />
  </View>;
}

function PhotoControls({ photo, hasPhoto, disabled, change, remove }) {
  const { styles, t } = useContext(Appearance);
  return <View style={styles.profileHeader}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('changePhoto')}
      disabled={disabled} onPress={change} style={styles.avatar}>
      {photo ? <Image source={{ uri: photo }} style={styles.avatarPhoto} /> : <PersonIcon large />}
      <View aria-hidden style={styles.cameraBadge}>
        <View style={styles.cameraBody}><View style={styles.cameraLens} /></View>
      </View>
    </Pressable>
    <View style={styles.profileActions}>
      <Pressable accessibilityRole="button" disabled={disabled} onPress={change} style={styles.photoAction}>
        <Text style={styles.photoActionText}>{t('changePhoto')}</Text>
      </Pressable>
      {hasPhoto && <Pressable accessibilityRole="button" disabled={disabled} onPress={remove} style={styles.photoAction}>
        <Text style={[styles.photoActionText, styles.photoActionMuted]}>{t('removePhoto')}</Text>
      </Pressable>}
    </View>
  </View>;
}

function AccountEditor({ account }) {
  const { styles, t } = useContext(Appearance);
  const savedName = account.profile?.name || account.user.user_metadata?.name || '';
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  async function run(action, errorKey) {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch {
      setError(errorKey);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.card, styles.summary]}>
      <PhotoControls photo={account.photo} hasPhoto={!!account.profile?.avatar_url} disabled={busy || !account.profile}
        change={() => run(async () => {
          const bytes = await pickAvatar();
          if (bytes) await account.savePhoto(bytes);
        }, 'photoError')}
        remove={() => run(account.removePhoto, 'removePhotoError')} />
      <Field label={t('yourName')} value={draft ?? savedName} onChangeText={setDraft}
        maxLength={40} editable={!busy && !!account.profile} />
      <Button disabled={busy || !account.profile || !draft?.trim() || draft.trim() === savedName}
        onPress={() => run(async () => {
          await account.saveProfile({ name: draft.trim() });
          setDraft(null);
        }, 'profileError')}>{t('saveName')}</Button>
      <Text style={styles.label}>{t('email')}</Text>
      <Text selectable style={styles.body}>{account.user.email}</Text>
      {!!(error || account.error) && <Text accessibilityRole="alert" style={styles.error}>{t(error || account.error)}</Text>}
      <Button disabled={busy} onPress={() => run(async () => {
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) throw error;
      }, 'accountError')}>{t('signOut')}</Button>
      {confirmDelete ? <>
        <Text style={styles.error}>{t('deleteAccountWarning')}</Text>
        <View style={styles.row}>
          <Button disabled={busy || !account.profile}
            onPress={() => run(account.deleteAccount, 'deleteAccountError')}>{t('deleteAccountConfirm')}</Button>
          <Button disabled={busy} onPress={() => setConfirmDelete(false)}>{t('cancel')}</Button>
        </View>
      </> : <Button disabled={busy || !account.profile}
        onPress={() => setConfirmDelete(true)}>{t('deleteAccount')}</Button>}
    </View>
  );
}

function WaitlistCard({ userId, join }) {
  const { styles, t } = useContext(Appearance);
  const [joined, setJoined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    isOnWaitlist(userId).then((saved) => {
      if (active && saved) setJoined(true);
    }).catch(() => {});
    return () => { active = false; };
  }, [userId]);

  async function registerInterest() {
    setBusy(true);
    setFailed(false);
    try {
      await join();
      setJoined(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.cardTitle}>{t('waitlistTitle')}</Text>
      <Text style={styles.body}>{t('waitlistBody')}</Text>
      {joined ? <Text accessibilityLiveRegion="polite" style={styles.body}>{t('waitlistJoined')}</Text>
        : <>
          {!!failed && <Text accessibilityRole="alert" style={styles.error}>{t('waitlistError')}</Text>}
          <Button active disabled={busy} onPress={registerInterest}>{t('tryPro')}</Button>
        </>}
    </View>
  );
}

function PlansScreen({ account, initialName, close }) {
  const { styles, t, money } = useContext(Appearance);
  const pro = hasProAccess(account.subscription);
  const [showSignIn, setShowSignIn] = useState(false);
  return (
    <>
      <Heading>{t('plansTitle')}</Heading>
      <Button onPress={close}>{t('close')}</Button>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('planFree')}</Text>
        <Text style={styles.body}>{t('freeFeatures')}</Text>
        {!pro && <Text style={styles.meta}>{t('currentPlan')}</Text>}
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('planPro')}</Text>
        <Text style={styles.body}>{t('proFeatures')}</Text>
        <Text style={styles.body}>{t('placeholderPrices', money(proPrices.monthlyCents), money(proPrices.yearlyCents))}</Text>
        <Text style={styles.meta}>{t('noPayments')}</Text>
        {pro && <Text style={styles.meta}>{t('currentPlan')}</Text>}
      </View>
      {!pro && account.ready && (account.user
        ? <WaitlistCard key={account.user.id} userId={account.user.id} join={account.joinWaitlist} />
        : showSignIn ? <AuthForm initialName={initialName} startSigningUp={false} />
          : <Button active onPress={() => setShowSignIn(true)}>{t('tryPro')}</Button>)}
    </>
  );
}

function BudgetScreen({ stock, prices, close }) {
  const { styles, t, recipes, money } = useContext(Appearance);
  const [budget, setBudget] = useState('');
  const [people, setPeople] = useState('2');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  function generate() {
    const amount = /^0+(?:[.,]0+)?$/.test(budget.trim()) ? 0 : parsePositiveNumber(budget);
    const servings = Number(people);
    if (amount === null || !Number.isInteger(servings) || servings < 1 || servings > 12) {
      setResult(null);
      return setError('weeklyBudgetInvalid');
    }
    const plan = weeklyBudgetPlan(stock, prices, servings, Math.floor(amount * 100 + 1e-8));
    setResult(plan);
    setError(plan ? '' : 'weeklyBudgetNoPlan');
  }

  return <>
    <Heading>{t('weeklyBudget')}</Heading>
    <Button onPress={close}>{t('close')}</Button>
    <View style={styles.card}>
      <Text style={styles.body}>{t('weeklyBudgetHint')}</Text>
      <Field label={t('weeklyBudgetAmount')} value={budget} onChangeText={setBudget} keyboardType="decimal-pad" maxLength={9} />
      <Field label={t('weeklyBudgetPeople')} value={people} onChangeText={setPeople} keyboardType="number-pad" maxLength={2} />
      <Button active onPress={generate}>{t('buildBudgetPlan')}</Button>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
    </View>
    {result && <View style={styles.card}>
      <Text style={styles.meta}>{t('weeklyBudgetResult', result.meals.length, money(result.cents))}</Text>
      {result.meals.map(({ id }, index) =>
        <Text key={index} style={styles.body}>{index + 1}. {recipes.find((recipe) => recipe.id === id).title}</Text>)}
    </View>}
  </>;
}

function localMonth(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function SpendingScreen({ purchases, close }) {
  const { styles, t, money, monthOf } = useContext(Appearance);
  const [offset, setOffset] = useState(0);
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const { lines, total } = monthlySpending(purchases, localMonth(month));
  return <>
    <Heading>{t('spendingHistory')}</Heading>
    <Button onPress={close}>{t('close')}</Button>
    <View style={styles.card}>
      <Text style={styles.body}>{t('spendingHint')}</Text>
      <Text style={styles.cardTitle}>{monthOf(month)}</Text>
      <View style={styles.row}>
        <Button onPress={() => setOffset((value) => value - 1)}>{t('previousMonth')}</Button>
        <Button disabled={offset === 0} onPress={() => setOffset((value) => value + 1)}>{t('nextMonth')}</Button>
      </View>
      {!lines.length ? <Text style={styles.body}>{t('spendingEmpty')}</Text> : <>
        <Text style={styles.meta}>{t('spendingTotal', money(total))}</Text>
        {lines.map(([category, cents]) => <View key={category} style={styles.field}>
          <Text style={styles.body}>{t(`category_${category}`)} · {money(cents)}</Text>
          <View style={styles.spendingTrack}>
            <View style={[styles.spendingBar, { width: `${total ? cents / total * 100 : 0}%` }]} />
          </View>
        </View>)}
      </>}
    </View>
  </>;
}

function Profile({ state, reset, openFavorites, account, sync, open }) {
  const { styles, t, money, timeOf } = useContext(Appearance);
  const summary = weeklySummary(state.activity, new Date(), state.prices);
  return (
    <>
      <Heading>{t('profile')}</Heading>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>{t('weekSummary')}</Text>
        {summary.used || summary.discarded || summary.cooked ? <>
          <Text style={styles.body}>{t('weekUsed', summary.used)}</Text>
          <Text style={styles.body}>{t('weekDiscarded', summary.discarded)}</Text>
          <Text style={styles.body}>{t('weekDiscardedValue', money(summary.discardedCents))}</Text>
          <Text style={styles.body}>{t('weekCooked', summary.cooked)}</Text>
        </> : <Text style={styles.body}>{t('weekEmpty')}</Text>}
      </View>
      {!account.ready ? <ActivityIndicator accessibilityLabel={t('accountLoading')} />
        : account.user ? <AccountEditor key={account.user.id} account={account} />
          : <AuthForm initialName={state.profile.name} />}
      {(sync.mode === 'conflict' || sync.mode === 'reset') && <View style={styles.card}>
        <Text style={styles.body}>{t(sync.mode === 'conflict' ? 'syncConflict' : 'syncResetPaused')}</Text>
        <View style={styles.row}>
          <Button onPress={sync.useAccountCopy}>{t('syncUseAccount')}</Button>
          {sync.mode === 'conflict' && <Button onPress={sync.usePhoneCopy}>{t('syncUsePhone')}</Button>}
        </View>
      </View>}
      {!!sync?.error && <Text accessibilityRole="alert" style={styles.error}>{t('syncError')}</Text>}
      {sync.mode === 'ready' && !!sync.savedAt && <Text accessibilityLiveRegion="polite" style={styles.body}>
        {t('syncedOk', timeOf(sync.savedAt))}
      </Text>}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('plansTitle')}</Text>
        <Text style={styles.body}>{t(hasProAccess(account.subscription) ? 'planPro' : 'planFree')}</Text>
        <Button onPress={() => open('plans')}>{t('viewPlans')}</Button>
        <View style={styles.row}>
          <Button onPress={() => open(hasProAccess(account.subscription) ? 'budget' : 'plans')}>
            {t('proFeature', t('weeklyBudget'))}
          </Button>
          <Button onPress={() => open(hasProAccess(account.subscription) ? 'spending' : 'plans')}>
            {t('proFeature', t('spendingHistory'))}
          </Button>
        </View>
      </View>
      <View style={styles.row}>
        <Button active onPress={openFavorites}>{t('favorites')} · {state.favorites.length}</Button>
      </View>
      <DataSettings state={state} reset={reset} />
    </>
  );
}

function DataSettings({ state, reset }) {
  const { styles, t } = useContext(Appearance);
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
      setError('exportError');
    }
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.cardTitle}>{t('data')}</Text>
      <Text style={styles.body}>{t('localData')}</Text>
      <Button onPress={exportData}>{t('export')}</Button>
      {confirm ? <>
        <Text style={styles.error}>{t('resetWarning')}</Text>
        <View style={styles.row}>
          <Button onPress={() => { reset(); setConfirm(false); }}>{t('resetAll')}</Button>
          <Button onPress={() => setConfirm(false)}>{t('cancel')}</Button>
        </View>
      </> : <Button onPress={() => setConfirm(true)}>{t('reset')}</Button>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
    </View>
  );
}

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function Heading({ children }) {
  const { styles } = useContext(Appearance);
  return <Text accessibilityRole="header" style={styles.heading}>{children}</Text>;
}

let writeQueue = Promise.resolve();

function PreferenceTile({ label, symbol, selected, stacked = false, onPress }) {
  const { styles } = useContext(Appearance);
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} aria-checked={selected}
      onPress={onPress} style={({ pressed }) => [
        styles.preferenceTile, stacked && styles.languageTile, selected && styles.preferenceSelected,
        pressed && styles.pressed,
      ]}>
      <Text style={[stacked ? styles.flag : styles.themeIcon, selected && styles.preferenceAccent]}>{symbol}</Text>
      <Text style={[styles.preferenceLabel, selected && styles.preferenceAccent]}>{label}</Text>
    </Pressable>
  );
}

function Preferences({ preferences, setPreferences, error, close }) {
  const { styles, t } = useContext(Appearance);
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.settingsHeading}>
        <Heading>{t('settings')}</Heading>
        <Button onPress={close}>{t('close')}</Button>
      </View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
      <View style={[styles.card, styles.preferenceCard]}>
        <Text accessibilityRole="header" style={styles.preferenceTitle}>{t('appearance')}</Text>
        <View style={styles.preferenceGrid} accessibilityRole="radiogroup" accessibilityLabel={t('appearance')}>
          {Object.keys(palettes).map((theme) => (
            <PreferenceTile key={theme} label={t(theme)} symbol={themeSymbols[theme]}
              selected={preferences.theme === theme} onPress={() => setPreferences({ ...preferences, theme })} />
          ))}
        </View>
      </View>
      <View style={[styles.card, styles.preferenceCard]}>
        <Text accessibilityRole="header" style={styles.preferenceTitle}>{t('language')}</Text>
        <View style={styles.preferenceGrid} accessibilityRole="radiogroup" accessibilityLabel={t('language')}>
          {Object.entries(languages).map(([language, label]) => (
            <PreferenceTile key={language} label={label} symbol={languageFlags[language]} stacked
              selected={preferences.language === language} onPress={() => setPreferences({ ...preferences, language })} />
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

let preferencesQueue = Promise.resolve();

function Workspace() {
  const account = useAccount();
  const [preferences, setPreferences] = useState(null);
  const [preferencesError, setPreferencesError] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { language, theme } = preferences ?? defaults;
  const palette = palettes[theme];
  const locale = useMemo(() => createLocale(language), [language]);
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { t } = locale;

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(preferencesKey).then((stored) => {
      if (!active) return;
      let saved = defaults;
      try {
        if (stored !== null) saved = parseSavedObject(stored);
      } catch {
        setPreferencesError('readError');
      }
      setPreferences({
        language: Object.hasOwn(languages, saved?.language) ? saved.language : defaults.language,
        theme: Object.hasOwn(palettes, saved?.theme) ? saved.theme : defaults.theme,
      });
    }).catch(() => {
      if (!active) return;
      setPreferences(defaults);
      setPreferencesError('readError');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') {
      document.documentElement.lang = language;
      document.documentElement.style.colorScheme = theme;
    }
  }, [language, theme]);

  function changePreferences(next) {
    setPreferences(next);
    preferencesQueue = preferencesQueue.then(() => AsyncStorage.setItem(preferencesKey, JSON.stringify(next)))
      .then(() => setPreferencesError(''))
      .catch(() => setPreferencesError('writeError'));
  }

  const [state, setState] = useState(null);
  const sync = useDataSync(account.user?.id, state, setState);
  const [tab, setTab] = useState('pantry');
  const [error, setError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [confirmRecovery, setConfirmRecovery] = useState(false);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKey).then((stored) => {
      if (!active) return;
      try {
        setState(stored === null ? initialState : parseLocalState(stored));
      } catch {
        setError('corruptLocalData');
      }
    }).catch(() => {
      if (active) setError('readError');
    });
    return () => { active = false; };
  }, [loadAttempt]);

  useEffect(() => {
    if (!state) return;
    writeQueue = writeQueue.then(() => state === initialState
      ? AsyncStorage.removeItem(storageKey) : AsyncStorage.setItem(storageKey, JSON.stringify(state)))
      .then(() => setError(''))
      .catch(() => setError('writeError'));
  }, [state]);

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const activeTab = ['favorites', 'urgent', 'leftovers'].includes(tab) ? 'recipes' : tab === 'weekly' ? 'shopping' : tab;
  const inventory = state?.inventory ?? [];
  const alerts = useSoon(inventory, today);
  const leftoverKeys = leftoverProducts(inventory, state?.device.leftovers ?? [], today);
  const reminders = useExpiryNotifications(state?.inventory, state?.device.expiryReminders, t, language);

  async function toggleReminders() {
    const enabled = !state.device.expiryReminders;
    if (enabled && !(await reminders.enable())) return;
    if (!enabled) reminders.clearError();
    setState((current) => ({ ...current, device: { ...current.device, expiryReminders: enabled } }));
  }
  const alertKeys = new Set(alerts.map(({ key }) => key));
  const soonKeys = new Set(alerts.filter(({ useBy }) => useBy >= today).map(({ key }) => key));
  const stock = availableInventory(inventory, today, state?.device.staples);
  const [undo, setUndo] = useState(null);

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(timer);
  }, [undo]);

  function offerUndo(restore) {
    setUndo({ restore, deadline: Date.now() + 5000 });
  }

  function removeMeal(id) {
    const index = state.meals.findIndex((meal) => meal.id === id);
    if (index === -1) return;
    const meal = state.meals[index];
    const checked = state.checked;
    setState((current) => ({ ...current, checked: {}, meals: current.meals.filter((entry) => entry.id !== id) }));
    offerUndo((current) => ({
      ...current,
      checked: { ...checked, ...current.checked },
      meals: restorePosition(current.meals, meal, index),
    }));
  }

  return (
    <Appearance.Provider value={{ ...locale, styles, palette }}>
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} />
        <View style={styles.shell}>
          <View style={styles.brand}>
            <Text style={styles.brandText}>WhatToCook</Text>
            <View style={styles.headerActions}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('settings')}
                aria-expanded={settingsOpen} disabled={!preferences} onPress={() => setSettingsOpen((open) => !open)}
                style={({ pressed }) => [styles.headerCircle, settingsOpen && styles.headerSelected,
                  pressed && styles.pressed, !preferences && styles.disabled]}>
                <Text style={styles.headerIcon}>⚙︎</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={t('profile')}
                aria-pressed={!settingsOpen && tab === 'profile'}
                onPress={() => { setSettingsOpen(false); setTab('profile'); }}
                style={({ pressed }) => [styles.headerCircle, !settingsOpen && tab === 'profile' && styles.headerSelected,
                  pressed && styles.pressed]}>
                {account.photo ? <Image source={{ uri: account.photo }} style={styles.headerPhoto} />
                  : <PersonIcon />}
              </Pressable>
            </View>
          </View>
          {settingsOpen && <Preferences preferences={preferences} setPreferences={changePreferences} error={preferencesError} close={() => setSettingsOpen(false)} />}
          <View style={settingsOpen ? styles.hidden : styles.page}>
            <ScrollView key={tab} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
              {!!error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
              {!state ? (error === 'corruptLocalData' ? (
                <View style={styles.card}>
                  {confirmRecovery ? <>
                    <Text style={styles.body}>{t('resetWarning')}</Text>
                    <View style={styles.row}>
                      <Button onPress={() => {
                        setConfirmRecovery(false);
                        setError('');
                        sync.resetLocal();
                      }}>{t('resetAll')}</Button>
                      <Button onPress={() => setConfirmRecovery(false)}>{t('cancel')}</Button>
                    </View>
                  </> : <Button onPress={() => setConfirmRecovery(true)}>{t('reset')}</Button>}
                </View>
              ) : error ? <Button onPress={() => { setError(''); setLoadAttempt((n) => n + 1); }}>{t('retry')}</Button>
                : <ActivityIndicator accessibilityLabel={t('loading')} color={palette.accent} />)
                : tab === 'pantry' ? <Pantry inventory={state.inventory} stock={stock} activity={state.activity} device={state.device} update={setState}
                  today={today} alerts={alerts} openAlerts={() => setTab('urgent')} openLeftovers={() => setTab('leftovers')}
                  leftoverKeys={leftoverKeys} reminders={reminders} toggleReminders={toggleReminders} offerUndo={offerUndo} cameraAllowed={!settingsOpen} />
                  : activeTab === 'recipes'
                    ? <Suggestions stock={stock} state={state} update={setState} initialSaved={tab === 'favorites'}
                      initialUrgent={tab === 'urgent'} initialLeftovers={tab === 'leftovers'} leftoverKeys={leftoverKeys} alertKeys={alertKeys} soonKeys={soonKeys} removeMeal={removeMeal} />
                    : tab === 'shopping' ? <Shopping state={state} stock={stock} update={setState} openWeek={() => setTab('weekly')} offerUndo={offerUndo} />
                      : tab === 'weekly' ? <WeeklyPlan meals={state.meals} update={setState} removeMeal={removeMeal} today={today}
                        openRecipes={() => setTab('recipes')} close={() => setTab('shopping')} />
                      : tab === 'plans' || (['budget', 'spending'].includes(tab) && !hasProAccess(account.subscription))
                        ? <PlansScreen account={account} initialName={state.profile.name} close={() => setTab('profile')} />
                        : tab === 'budget' ? <BudgetScreen stock={stock} prices={state.prices} close={() => setTab('profile')} />
                          : tab === 'spending' ? <SpendingScreen purchases={state.purchases} close={() => setTab('profile')} />
                            : <Profile state={state} account={account} sync={sync} reset={() => { setUndo(null); sync.resetLocal(); }}
                              open={setTab} openFavorites={() => setTab('favorites')} />}
            </ScrollView>
            {undo && <View style={styles.snackbar}>
              <Text accessibilityLiveRegion="polite" style={styles.body}>{t('deleted')}</Text>
              <Button onPress={() => {
                if (Date.now() < undo.deadline) setState(undo.restore);
                setUndo(null);
              }}>{t('undo')}</Button>
            </View>}
            <View style={styles.nav} accessibilityRole="tablist">
              {tabs.map((entry) => <Button key={entry} role="tab" active={entry === activeTab} onPress={() => setTab(entry)}>{t(entry)}</Button>)}
            </View>
          </View>
        </View>
      </SafeAreaView>
    </Appearance.Provider>
  );
}

export default function App() {
  return <SafeAreaProvider><Workspace /></SafeAreaProvider>;
}

const createStyles = (palette) => StyleSheet.create({
  barcodePreview: { height: 220, borderRadius: 14, overflow: 'hidden', backgroundColor: palette.canvas },
  expiryBadge: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 5,
    backgroundColor: palette.summary },
  snackbar: { padding: 8, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8,
    justifyContent: 'space-between', backgroundColor: palette.summary },
  department: { gap: 9 },
  spendingTrack: { height: 7, borderRadius: 4, backgroundColor: palette.button, overflow: 'hidden' },
  spendingBar: { height: '100%', borderRadius: 4, backgroundColor: palette.accent },
  safe: { flex: 1, backgroundColor: palette.canvas },
  shell: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  page: { flex: 1 },
  hidden: { display: 'none' },
  brand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    backgroundColor: palette.surface, paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderColor: palette.border },
  brandText: { fontSize: 23, fontWeight: '800', letterSpacing: -0.8, color: palette.accent },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerCircle: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: 'transparent',
    alignItems: 'center', justifyContent: 'center', backgroundColor: palette.button },
  headerSelected: { borderColor: palette.accent, backgroundColor: palette.summary },
  headerIcon: { fontSize: 28, lineHeight: 34, color: palette.accent },
  headerPhoto: { width: 44, height: 44, borderRadius: 22 },
  pressed: { opacity: 0.75 },
  settingsHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
    justifyContent: 'space-between', gap: 8 },
  preferenceCard: { padding: 16, gap: 16, borderRadius: 26 },
  preferenceTitle: { color: palette.ink, fontSize: 23, fontWeight: '700' },
  preferenceGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  preferenceTile: { width: '48.5%', minHeight: 68, padding: 8, gap: 7, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: 1.5,
    borderColor: palette.border, backgroundColor: palette.canvas },
  languageTile: { minHeight: 105, flexDirection: 'column' },
  preferenceSelected: { borderColor: palette.accent, backgroundColor: palette.summary },
  preferenceLabel: { color: palette.ink, fontSize: 19, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  preferenceAccent: { color: palette.accent },
  themeIcon: { color: palette.ink, fontSize: 23 },
  flag: { fontSize: 27 },
  content: { padding: 16, gap: 14, paddingBottom: 28 },
  heading: { fontSize: 30, fontWeight: '800', letterSpacing: -0.8, color: palette.ink },
  card: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 20, padding: 15, gap: 10 },
  profileHeader: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  profileActions: { flex: 1, alignItems: 'flex-start' },
  photoAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  photoActionText: { color: palette.accent, fontSize: 16, fontWeight: '700' },
  photoActionMuted: { color: palette.placeholder },
  avatar: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center',
    backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border },
  avatarPhoto: { width: 102, height: 102, borderRadius: 51 },
  person: { alignItems: 'center', gap: 2 },
  personLarge: { transform: [{ scale: 2.15 }] },
  personHead: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.accent },
  personBody: { width: 16, height: 8, borderTopLeftRadius: 8, borderTopRightRadius: 8,
    borderBottomLeftRadius: 2, borderBottomRightRadius: 2, backgroundColor: palette.accent },
  cameraBadge: { position: 'absolute', bottom: -2, right: -2, width: 34, height: 34, borderRadius: 17,
    backgroundColor: palette.active, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: palette.surface },
  cameraBody: { width: 16, height: 12, borderRadius: 3, borderWidth: 1.5, borderColor: palette.onActive,
    alignItems: 'center', justifyContent: 'center' },
  cameraLens: { width: 6, height: 6, borderRadius: 3, borderWidth: 1, borderColor: palette.onActive },
  cardTitle: { fontSize: 21, fontWeight: '800', color: palette.ink },
  body: { fontSize: 16, lineHeight: 23, color: palette.ink },
  meta: { fontSize: 15, fontWeight: '700', color: palette.accent },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  button: { borderRadius: 14, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8,
    justifyContent: 'center', backgroundColor: palette.button },
  active: { backgroundColor: palette.active },
  disabled: { opacity: 0.55 },
  buttonText: { color: palette.ink, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  activeText: { color: palette.onActive },
  field: { gap: 4 },
  label: { color: palette.ink, fontSize: 15, fontWeight: '700' },
  input: { borderWidth: 1, borderColor: palette.input, borderRadius: 12, minHeight: 46,
    paddingHorizontal: 12, paddingVertical: 8, fontSize: 16, color: palette.ink },
  error: { color: palette.error, fontSize: 16, lineHeight: 22 },
  summary: { backgroundColor: palette.summary },
  total: { color: palette.accent, fontSize: 34, fontWeight: '800' },
  nav: { backgroundColor: palette.surface, padding: 8, borderTopWidth: 1, borderColor: palette.border,
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-evenly', gap: 4 },
});
