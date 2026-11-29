import { ingredients, recipes } from './catalog';
import { normalized } from './model';
import { recipeTranslations } from './recipeTranslations';

export const languages = { lv: 'Latviešu', en: 'English', ru: 'Русский', fr: 'Français' };

const messages = {
  settings: ['Iestatījumi', 'Settings', 'Настройки', 'Paramètres'],
  close: ['Aizvērt', 'Close', 'Закрыть', 'Fermer'],
  appearance: ['Izskats', 'Appearance', 'Внешний вид', 'Apparence'],
  light: ['Gaišs', 'Light', 'Светлая', 'Clair'],
  dark: ['Tumšs', 'Dark', 'Тёмная', 'Sombre'],
  language: ['Valoda', 'Language', 'Язык', 'Langue'],
  pantry: ['Krājumi', 'Pantry', 'Запасы', 'Réserves'],
  recipes: ['Receptes', 'Recipes', 'Рецепты', 'Recettes'],
  shopping: ['Pirkumi', 'Shopping', 'Покупки', 'Courses'],
  weekSummary: ['Nedēļas kopsavilkums', 'Weekly summary', 'Итоги недели', 'Bilan de la semaine'],
  weekEmpty: ['Pagaidām nav datu. Atzīmē izlietotos produktus krājumu sadaļā.', 'No activity yet. Mark used ingredients in your pantry.', 'Пока нет данных. Отмечайте использованные продукты в кладовой.', 'Aucune activité pour le moment. Indiquez les ingrédients utilisés dans vos réserves.'],
  weekUsed: ['Izlietotie produkti: {0}', 'Products used: {0}', 'Использовано продуктов: {0}', 'Produits utilisés : {0}'],
  weekDiscarded: ['Izmestie produkti: {0}', 'Products discarded: {0}', 'Выброшено продуктов: {0}', 'Produits jetés : {0}'],
  weekDiscardedValue: ['Izmesto produktu aptuvenā vērtība: {0}', 'Estimated value of discarded products: {0}', 'Примерная стоимость выброшенных продуктов: {0}', 'Valeur estimée des produits jetés : {0}'],
  weekCooked: ['Pagatavotie ēdieni: {0}', 'Meals cooked: {0}', 'Приготовлено блюд: {0}', 'Plats préparés : {0}'],
  cooked: ['Pagatavots', 'Cooked', 'Приготовлено', 'Préparé'],
  cookedMeal: ['Atzīmēt kā pagatavotu: {0}', 'Mark as cooked: {0}', 'Отметить как приготовленное: {0}', 'Marquer comme préparé : {0}'],
  cookedDone: ['Atzīmēts kā pagatavots: {0}. Krājumi atjaunināti.', 'Marked as cooked: {0}. Pantry updated.', 'Отмечено как приготовленное: {0}. Запасы обновлены.', 'Marqué comme préparé : {0}. Réserves mises à jour.'],
  removePlannedMeal: ['Izņemt no plāna', 'Remove from plan', 'Убрать из плана', 'Retirer du plan'],
  deleteAccount: ['Dzēst kontu', 'Delete account', 'Удалить аккаунт', 'Supprimer le compte'],
  deleteAccountWarning: ['Konts, vārds un fotoattēls tiks izdzēsti neatgriezeniski. Pierakstīties vairs nevarēs. Dati tālrunī paliks, līdz tos izdzēsīsi.', 'Your account, name and photo will be permanently deleted. You will no longer be able to sign in. Data on this phone stays until you reset it.', 'Аккаунт, имя и фото будут удалены навсегда. Войти в аккаунт больше нельзя. Данные на телефоне останутся, пока вы их не сбросите.', 'Votre compte, votre nom et votre photo seront définitivement supprimés. Vous ne pourrez plus vous connecter. Les données sur ce téléphone resteront jusqu’à leur réinitialisation.'],
  deleteAccountConfirm: ['Dzēst kontu uz visiem laikiem', 'Permanently delete account', 'Удалить аккаунт навсегда', 'Supprimer définitivement le compte'],
  deleteAccountError: ['Neizdevās dzēst kontu. Mēģini vēlreiz.', 'Could not delete the account. Try again.', 'Не удалось удалить аккаунт. Попробуйте ещё раз.', 'Impossible de supprimer le compte. Réessayez.'],
  edit: ['Labot', 'Edit', 'Изменить', 'Modifier'],
  editItem: ['Labot: {0}', 'Edit: {0}', 'Изменить: {0}', 'Modifier : {0}'],
  save: ['Saglabāt', 'Save', 'Сохранить', 'Enregistrer'],
  onlyHave: ['Tikai no tā, kas ir mājās', 'Only what I have', 'Только из того, что есть', 'Seulement avec ce que j’ai'],
  setOwnPrice: ['Sava cena', 'My price', 'Своя цена', 'Mon prix'],
  setOwnPriceFor: ['Sava cena: {0}', 'My price: {0}', 'Своя цена: {0}', 'Mon prix : {0}'],
  ownPriceUnit: ['Cena (€ par 1 {0})', 'Price (€ per 1 {0})', 'Цена (€ за 1 {0})', 'Prix (€ pour 1 {0})'],
  ownPricePlaceholder: ['Atstāj tukšu, lai lietotu kataloga cenu', 'Leave blank to use the catalog price', 'Оставьте пустым для цены из каталога', 'Laissez vide pour utiliser le prix du catalogue'],
  ownPriceError: ['Ievadi cenu, kas lielāka par nulli.', 'Enter a price greater than zero.', 'Введите цену больше нуля.', 'Saisissez un prix supérieur à zéro.'],
  ownPriceNote: ['Izmantota tava cena', 'Using your price', 'Используется ваша цена', 'Votre prix est utilisé'],
  emptyPantryHint: ['1. Pievieno produktus, kas ir mājās. 2. Izvēlies recepti. 3. Atver pirkumu sarakstu.', '1. Add ingredients you have at home. 2. Choose a recipe. 3. Open the shopping list.', '1. Добавьте продукты, которые есть дома. 2. Выберите рецепт. 3. Откройте список покупок.', '1. Ajoutez les ingrédients que vous avez. 2. Choisissez une recette. 3. Ouvrez la liste de courses.'],
  syncedOk: ['Sinhronizēts · {0}', 'Synced · {0}', 'Синхронизировано · {0}', 'Synchronisé · {0}'],
  syncError: ['Sinhronizācija neizdevās. Dati palika ierīcē.', 'Could not sync. Your data is still on this device.', 'Не удалось синхронизировать. Данные остались на устройстве.', 'La synchronisation a échoué. Vos données sont toujours sur cet appareil.'],
  planFree: ['Bezmaksas versija', 'Free version', 'Бесплатная версия', 'Version gratuite'],
  planPro: ['Paplašinātā versija', 'Extended version', 'Расширенная версия', 'Version étendue'],
  waitlistTitle: ['Paplašinātā versija', 'Extended version', 'Расширенная версия', 'Version étendue'],
  waitlistBody: ['Maksas versija vēl nav pieejama. Nospiežot pogu, tu tikai izrādi interesi. Nekas nav jāmaksā.', 'There is no paid version yet. Tap the button to register your interest at no cost.', 'Платной версии пока нет. Если нажмёте кнопку, мы запишем ваш интерес, и вы ничего не оплачиваете.', 'La version payante n’est pas encore disponible. Ce bouton indique simplement votre intérêt, sans frais.'],
  waitlistJoin: ['Vēlos izmēģināt', 'I’d like to try it', 'Хочу попробовать', 'J’aimerais essayer'],
  waitlistJoined: ['Paldies! Tu esi sarakstā. Paziņosim, kad būs pieejama paplašinātā versija.', 'Thanks! You’re on the list. We’ll let you know when the extended version is available.', 'Спасибо! Вы в списке. Мы сообщим, когда появится расширенная версия.', 'Merci ! Vous êtes sur la liste. Nous vous préviendrons quand la version étendue sera disponible.'],
  waitlistError: ['Neizdevās pierakstīties. Mēģini vēlreiz.', 'Could not join the list. Try again.', 'Не удалось записаться. Попробуйте ещё раз.', 'Impossible de rejoindre la liste. Réessayez.'],
  waitlistSignIn: ['Pieraksties savā kontā, lai pievienotos sarakstam.', 'Sign in to join the list.', 'Войдите в аккаунт, чтобы записаться в список.', 'Connectez-vous pour rejoindre la liste.'],
  profile: ['Profils', 'Profile', 'Профиль', 'Profil'],
  accountsUnavailable: ['Konti vēl nav pieejami.', 'Accounts are not set up yet.', 'Вход и регистрация пока недоступны.', 'Les comptes ne sont pas encore configurés.'],
  accountLoading: ['Notiek konta ielāde', 'Loading account', 'Загрузка аккаунта', 'Chargement du compte'],
  signUp: ['Izveidot kontu', 'Sign up', 'Зарегистрироваться', 'Créer un compte'],
  signIn: ['Ieiet', 'Sign in', 'Войти', 'Se connecter'],
  signOut: ['Izrakstīties', 'Sign out', 'Выйти из аккаунта', 'Se déconnecter'],
  switchToSignIn: ['Jau ir konts? Ieiet', 'Already have an account? Sign in', 'Уже есть аккаунт? Войти', 'Déjà un compte ? Se connecter'],
  switchToSignUp: ['Nav konta? Reģistrēties', 'No account? Sign up', 'Нет аккаунта? Зарегистрироваться', 'Pas de compte ? Créer un compte'],
  email: ['E-pasts', 'Email', 'Электронная почта', 'Adresse e-mail'],
  password: ['Parole', 'Password', 'Пароль', 'Mot de passe'],
  accountFields: ['Aizpildi visus laukus.', 'Fill in all fields.', 'Заполни все поля.', 'Remplissez tous les champs.'],
  accountEmailError: ['Ievadi derīgu e-pasta adresi.', 'Enter a valid email address.', 'Введи действительный адрес электронной почты.', 'Saisissez une adresse e-mail valide.'],
  accountPasswordError: ['Izvēlies drošu paroli ar vismaz 6 rakstzīmēm.', 'Choose a strong password with at least 6 characters.', 'Выбери надёжный пароль длиной от 6 символов.', 'Choisissez un mot de passe solide d’au moins 6 caractères.'],
  accountCredentialsError: ['Nepareizs e-pasts vai parole.', 'Incorrect email or password.', 'Неверная почта или пароль.', 'Adresse e-mail ou mot de passe incorrect.'],
  accountExists: ['Šai e-pasta adresei jau ir konts. Mēģini ieiet.', 'This email already has an account. Try signing in.', 'На эту почту уже есть аккаунт. Попробуй войти.', 'Un compte existe déjà pour cette adresse. Essayez de vous connecter.'],
  accountCheckEmail: ['Pārbaudi e-pastu un apstiprini savu adresi.', 'Check your email and confirm your address.', 'Проверь почту и подтверди свой адрес.', 'Consultez vos e-mails et confirmez votre adresse.'],
  accountRateLimit: ['Pārāk daudz mēģinājumu. Pamēģini vēlāk.', 'Too many attempts. Try again later.', 'Слишком много попыток. Попробуй позже.', 'Trop de tentatives. Réessayez plus tard.'],
  accountError: ['Darbība neizdevās. Pārbaudi savienojumu un mēģini vēlreiz.', 'Could not complete the action. Check your connection and try again.', 'Не удалось выполнить действие. Проверь подключение и попробуй ещё раз.', 'Action impossible. Vérifiez votre connexion et réessayez.'],
  changePhoto: ['Mainīt fotoattēlu', 'Change photo', 'Изменить фото', 'Changer la photo'],
  yourName: ['Tavs vārds', 'Your name', 'Твоё имя', 'Votre nom'],
  removePhoto: ['Noņemt fotoattēlu', 'Remove photo', 'Удалить фото', 'Supprimer la photo'],
  removePhotoError: ['Neizdevās noņemt fotoattēlu.', 'Could not remove your photo.', 'Не удалось удалить фото.', 'Impossible de supprimer la photo.'],
  saveName: ['Saglabāt vārdu', 'Save name', 'Сохранить имя', 'Enregistrer le nom'],
  profileError: ['Neizdevās ielādēt vai saglabāt profilu.', 'Could not load or save your profile.', 'Не удалось загрузить или сохранить профиль.', 'Impossible de charger ou d’enregistrer le profil.'],
  photoError: ['Neizdevās saglabāt fotoattēlu. Izvēlies citu attēlu vai mēģini vēlreiz.', 'Could not save your photo. Choose another image or try again.', 'Не удалось сохранить фото. Выбери другое изображение или попробуй ещё раз.', 'Impossible d’enregistrer la photo. Choisissez une autre image ou réessayez.'],
  data: ['Mani dati', 'My data', 'Мои данные', 'Mes données'],
  atHome: ['Kas ir mājās?', 'What’s at home?', 'Что есть дома?', 'Qu’y a-t-il à la maison ?'],
  product: ['Produkts', 'Ingredient', 'Продукт', 'Ingrédient'],
  exampleProduct: ['Piemēram, kartupeļi', 'For example, potatoes', 'Например, картофель', 'Par exemple, pommes de terre'],
  quantity: ['Daudzums ({0}, pēc izvēles)', 'Quantity ({0}, optional)', 'Количество ({0}, необязательно)', 'Quantité ({0}, facultatif)'],
  useByField: ['Derīgs līdz (pēc izvēles)', 'Use by (optional)', 'Годен до (необязательно)', 'À utiliser avant (facultatif)'],
  dateFormat: ['GGGG-MM-DD', 'YYYY-MM-DD', 'ГГГГ-ММ-ДД', 'AAAA-MM-JJ'],
  productError: ['Ievadi produkta nosaukumu.', 'Enter an ingredient name.', 'Введите название продукта.', 'Saisissez un nom d’ingrédient.'],
  quantityError: ['Ievadi daudzumu, kas lielāks par nulli.', 'Enter a quantity greater than zero.', 'Введите количество больше нуля.', 'Saisissez une quantité supérieure à zéro.'],
  dateError: ['Ievadi datumu formātā {0}.', 'Enter a date in {0} format.', 'Введите дату в формате {0}.', 'Saisissez une date au format {0}.'],
  add: ['Pievienot krājumiem', 'Add to pantry', 'Добавить в запасы', 'Ajouter aux réserves'],
  myPantry: ['Mani krājumi', 'My pantry', 'Мои запасы', 'Mes réserves'],
  emptyPantry: ['Pievieno produktus, lai redzētu, ko vari pagatavot.', 'Add ingredients to see what you can cook.', 'Добавьте продукты, чтобы увидеть, что можно приготовить.', 'Ajoutez des ingrédients pour voir quoi cuisiner.'],
  expired: ['Derīguma termiņš beidzies', 'Expired', 'Срок истёк', 'Périmé'],
  useBy: ['Derīgs līdz', 'Use by', 'Годен до', 'À utiliser avant'],
  used: ['Izlietots', 'Used', 'Использовано', 'Utilisé'],
  discarded: ['Izmests', 'Discarded', 'Выброшено', 'Jeté'],
  cook: ['Ko pagatavot?', 'What to cook?', 'Что приготовить?', 'Que cuisiner ?'],
  suggestions: ['Ieteikumi', 'Suggestions', 'Подборка', 'Suggestions'],
  favorites: ['Izlase', 'Favorites', 'Избранное', 'Favoris'],
  search: ['Meklēt pēc nosaukuma', 'Search by name', 'Поиск по названию', 'Rechercher par nom'],
  exampleRecipe: ['Piemēram, zupa', 'For example, soup', 'Например, суп', 'Par exemple, soupe'],
  cookTime: ['Pagatavošanas laiks', 'Cooking time', 'Время приготовления', 'Temps de préparation'],
  upTo: ['Līdz {0} min', 'Up to {0} min', 'До {0} мин', 'Jusqu’à {0} min'],
  anyTime: ['Jebkurš', 'Any', 'Любое', 'Tous'],
  servings: ['Porcijas', 'Servings', 'Порции', 'Portions'],
  servingCount: ['Porcijas: {0}', 'Servings: {0}', 'Порции: {0}', 'Portions : {0}'],
  budget: ['Budžets trūkstošajiem produktiem, €', 'Budget for missing ingredients, €', 'Бюджет на недостающее, €', 'Budget pour les ingrédients manquants, €'],
  unlimited: ['Bez ierobežojuma', 'No limit', 'Без ограничения', 'Sans limite'],
  budgetError: ['Ievadi skaitli, kas nav mazāks par nulli.', 'Enter a number of zero or more.', 'Введите число от 0.', 'Saisissez un nombre égal ou supérieur à zéro.'],
  noRecipes: ['Šiem filtriem neatbilst neviena recepte.', 'No recipes match these filters.', 'По этим фильтрам блюд нет.', 'Aucune recette ne correspond à ces filtres.'],
  minutes: ['{0} min', '{0} min', '{0} мин', '{0} min'],
  buyCost: ['Pirkumiem aptuveni {0}', 'About {0} to buy', 'Докупить примерно на {0}', 'Environ {0} d’achats'],
  canCook: ['Var pagatavot no krājumiem', 'Ready to cook from your pantry', 'Можно приготовить из запасов', 'À cuisiner avec vos réserves'],
  have: ['Ir mājās', 'On hand', 'Есть дома', 'Déjà disponibles'],
  none: ['Nav krājumos', 'Nothing on hand', 'Нет в запасах', 'Rien en réserve'],
  toBuy: ['Jānopērk', 'To buy', 'Докупить', 'À acheter'],
  haveAll: ['Viss ir mājās', 'Nothing to buy', 'Всё есть', 'Rien à acheter'],
  staples: ['Ūdens, sāls un eļļa ir pamata krājumi.', 'Water, salt and oil are considered pantry staples.', 'Вода, соль и масло считаются базовыми запасами.', 'L’eau, le sel et l’huile sont considérés comme des produits de base.'],
  hideRecipe: ['Paslēpt recepti', 'Hide recipe', 'Скрыть рецепт', 'Masquer la recette'],
  showRecipe: ['Kā pagatavot', 'How to cook', 'Как приготовить', 'Voir la préparation'],
  unFavorite: ['Izņemt no izlases', 'Remove from favorites', 'Убрать из избранного', 'Retirer des favoris'],
  favorite: ['Pievienot izlasei', 'Add to favorites', 'В избранное', 'Ajouter aux favoris'],
  unPlan: ['Izņemt no pirkumu plāna', 'Remove from shopping plan', 'Убрать из плана покупок', 'Retirer du plan de courses'],
  plan: ['Pievienot pirkumu plānam', 'Add to shopping plan', 'Добавить в план покупок', 'Ajouter au plan de courses'],
  more: ['Rādīt vēl', 'Show more', 'Показать ещё', 'Afficher plus'],
  shoppingList: ['Pirkumu saraksts', 'Shopping list', 'Список покупок', 'Liste de courses'],
  estimatedTotal: ['Aptuvenā summa', 'Estimated total', 'Ориентировочная сумма', 'Total estimé'],
  shoppingSummary: ['Ēdieni plānā: {0} · Jānopērk: {1}', 'Planned meals: {0} · Ingredients to buy: {1}', 'Блюда в плане: {0} · Докупить продуктов: {1}', 'Repas prévus : {0} · Ingrédients à acheter : {1}'],
  noPlan: ['Pievieno ēdienus sadaļā «Receptes».', 'Add meals from the Recipes tab.', 'Добавьте блюда из вкладки «Рецепты».', 'Ajoutez des plats depuis l’onglet Recettes.'],
  noShopping: ['Visi plānam vajadzīgie produkti jau ir krājumos.', 'Everything on the plan is already in your pantry.', 'Все продукты для плана уже в запасах.', 'Tous les ingrédients prévus sont déjà dans vos réserves.'],
  estimate: ['Aptuveni {0}', 'About {0}', 'Примерно {0}', 'Environ {0}'],
  transfer: ['Pārvietot atzīmēto uz krājumiem', 'Move checked items to pantry', 'Перенести отмеченное в запасы', 'Ajouter les achats cochés aux réserves'],
  plannedMeals: ['Ēdieni plānā', 'Planned meals', 'Блюда в плане', 'Repas prévus'],
  removeMeal: ['Izņemt no plāna: {0}', 'Remove from plan: {0}', 'Убрать из плана: {0}', 'Retirer du plan : {0}'],
  localData: ['Vietējais profils, krājumi, izlase, pirkumi un lietošanas vēsture tiek glabāti šajā ierīcē.', 'Your local profile, pantry, favorites, shopping and usage history are stored on this device.', 'Локальный профиль, запасы, избранное, покупки и история использования хранятся на этом устройстве.', 'Le profil local, les réserves, les favoris, les courses et l’historique sont stockés sur cet appareil.'],
  export: ['Eksportēt datus', 'Export data', 'Экспортировать данные', 'Exporter les données'],
  exportError: ['Neizdevās eksportēt datus.', 'Could not export data.', 'Не удалось экспортировать данные.', 'Impossible d’exporter les données.'],
  resetWarning: ['Lietotnes dati šajā ierīcē tiks dzēsti.', 'The app’s local data will be deleted.', 'Данные приложения на этом устройстве будут удалены.', 'Les données locales de l’application seront supprimées.'],
  resetAll: ['Dzēst visus datus', 'Delete all data', 'Удалить все данные', 'Supprimer toutes les données'],
  cancel: ['Atcelt', 'Cancel', 'Отмена', 'Annuler'],
  reset: ['Dzēst datus', 'Delete data', 'Удалить данные', 'Supprimer les données'],
  readError: ['Neizdevās ielādēt saglabātos datus.', 'Could not load saved data.', 'Не удалось прочитать сохранённые данные.', 'Impossible de charger les données enregistrées.'],
  writeError: ['Neizdevās saglabāt izmaiņas ierīcē.', 'Could not save changes on this device.', 'Не удалось сохранить изменения на устройстве.', 'Impossible d’enregistrer les modifications sur cet appareil.'],
  retry: ['Mēģināt vēlreiz', 'Retry', 'Повторить', 'Réessayer'],
  loading: ['Notiek krājumu ielāde', 'Loading pantry', 'Загрузка запасов', 'Chargement des réserves'],
};

const ingredientNames = {
  egg: ['Olas', 'Eggs', 'Œufs'],
  tomato: ['Tomāti', 'Tomatoes', 'Tomates'],
  onion: ['Sīpoli', 'Onions', 'Oignons'],
  potato: ['Kartupeļi', 'Potatoes', 'Pommes de terre'],
  carrot: ['Burkāni', 'Carrots', 'Carottes'],
  rice: ['Rīsi', 'Rice', 'Riz'],
  pasta: ['Makaroni', 'Pasta', 'Pâtes'],
  lentil: ['Lēcas', 'Lentils', 'Lentilles'],
  beans: ['Konservētas pupiņas', 'Canned beans', 'Haricots en conserve'],
  chickpea: ['Konservēti turku zirņi', 'Canned chickpeas', 'Pois chiches en conserve'],
  bread: ['Maize', 'Bread', 'Pain'],
  cheese: ['Siers', 'Cheese', 'Fromage'],
  milk: ['Piens', 'Milk', 'Lait'],
  yogurt: ['Dabīgais jogurts', 'Plain yogurt', 'Yaourt nature'],
  oats: ['Auzu pārslas', 'Rolled oats', 'Flocons d’avoine'],
  apple: ['Āboli', 'Apples', 'Pommes'],
  cucumber: ['Gurķi', 'Cucumbers', 'Concombres'],
  cabbage: ['Kāposti', 'Cabbage', 'Chou'],
  peas: ['Saldēti zirnīši', 'Frozen peas', 'Petits pois surgelés'],
  pepper: ['Paprika', 'Bell pepper', 'Poivron'],
  chicken: ['Vistas fileja', 'Chicken breast', 'Filet de poulet'],
  tuna: ['Konservēts tuncis', 'Canned tuna', 'Thon en conserve'],
  lemon: ['Citrons', 'Lemon', 'Citron'],
  flour: ['Milti', 'Flour', 'Farine'],
  banana: ['Banāni', 'Bananas', 'Bananes'],
};

const aliases = {
  egg: ['ola', 'egg', 'œuf', 'oeuf', 'oeufs'],
  tomato: ['tomāts', 'tomate'],
  onion: ['sīpols', 'oignon'],
  potato: ['kartupelis', 'potatoes', 'pomme de terre'],
  carrot: ['burkāns', 'carotte'],
  lentil: ['lēca', 'lentille'],
  beans: ['pupiņas', 'haricots'],
  chickpea: ['turku zirņi', 'pois chiches'],
  yogurt: ['jogurts', 'yogurt', 'yaourt'],
  oats: ['oats', 'avoine'],
  apple: ['ābols', 'pomme'],
  cucumber: ['gurķis', 'concombre'],
  peas: ['zirņi', 'petits pois'],
  chicken: ['vista', 'poulet'],
  tuna: ['tuncis', 'thon'],
  banana: ['banāns', 'banane'],
};

export function searchKey(value) {
  return normalized(value).replace(/œ/g, 'oe').normalize('NFD').replace(/([a-z])[\u0300-\u036f]+/g, '$1').normalize('NFC');
}

const searchNames = Object.fromEntries(Object.entries(ingredients).map(([key, [name, , , existing]]) => [
  key, [name, ...ingredientNames[key], ...existing.split(' '), ...(aliases[key] ?? [])].map(searchKey),
]));

const unitLabels = {
  'г': ['g', 'g', 'г', 'g'],
  'мл': ['ml', 'ml', 'мл', 'ml'],
  'шт.': ['gab.', 'pcs', 'шт.', 'pièces'],
  'ломт.': ['šķēles', 'slices', 'ломт.', 'tranches'],
};

export function createLocale(language) {
  const index = Object.keys(languages).indexOf(language);
  const t = (key, ...values) => messages[key][index].replace(/\{(\d+)\}/g, (_, number) => values[number]);
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  const price = new Intl.NumberFormat(language, { style: 'currency', currency: 'EUR' });
  const time = new Intl.DateTimeFormat(language, { dateStyle: 'short', timeStyle: 'short' });
  const unitOf = (key) => unitLabels[ingredients[key]?.[1] ?? 'шт.'][index];

  return {
    t, unitOf,
    timeOf: (value) => time.format(new Date(value)),
    nameOf: (key) => ingredients[key]
      ? language === 'ru' ? ingredients[key][0] : ingredientNames[key][language === 'fr' ? 2 : index]
      : key.slice(7),
    amountOf: (key, amount) => `${number.format(amount)} ${unitOf(key)}`,
    money: (cents) => price.format(cents / 100),
    ingredientKey: (query) => {
      const needle = searchKey(query);
      return Object.keys(searchNames).find((key) => searchNames[key].includes(needle)) ?? `custom:${normalized(query)}`;
    },
    ingredientMatches: (query) => {
      const needle = searchKey(query);
      return Object.keys(searchNames).filter((key) => searchNames[key].some((name) => name.includes(needle)));
    },
    recipes: language === 'ru' ? recipes : recipes.map((recipe) => {
      const [title, instructions] = recipeTranslations[language][recipe.id - 1];
      return { ...recipe, title, instructions };
    }),
  };
}
