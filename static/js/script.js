
// ==========================================
// WEATHERFLOW — основной JavaScript
// ==========================================

const API = {
    cities: '/api/cities',
    weather: '/api/weather',
    forecast: '/api/forecast',
    search: '/api/search'
};

const REFRESH_INTERVAL = 10 * 60 * 1000;

// Основные элементы интерфейса
const weatherGrid = document.getElementById('weatherGrid');
const favoritesGrid = document.getElementById('favoritesGrid');
const favoritesSection = document.getElementById('favoritesSection');

const searchForm = document.getElementById('searchForm');
const citySearch = document.getElementById('citySearch');
const searchResults = document.getElementById('searchResults');

const lastUpdate = document.getElementById('lastUpdate');
const forecastCity = document.getElementById('forecastCity');
const chartLoading = document.getElementById('chartLoading');
const notification = document.getElementById('notification');

// Состояние приложения
let cities = [];
let weatherData = {};
let selectedCity = null;
let weatherChart = null;
let notificationTimer = null;

// Избранное загружается из localStorage
let favorites = loadFavorites();


// ==========================================
// Работа с localStorage
// ==========================================

function loadFavorites() {
    try {
        const saved = JSON.parse(
            localStorage.getItem('weatherFavorites')
        );

        return Array.isArray(saved) ? saved : [];
    } catch (error) {
        console.error('Ошибка чтения избранного:', error);
        return [];
    }
}


function saveFavorites() {
    localStorage.setItem(
        'weatherFavorites',
        JSON.stringify(favorites)
    );
}


function cityId(city) {
    return `${city.lat.toFixed(3)}_${city.lon.toFixed(3)}`;
}


function isFavorite(city) {
    return favorites.some(
        item => cityId(item) === cityId(city)
    );
}


// ==========================================
// Вспомогательные функции
// ==========================================

async function fetchJSON(url) {
    const response = await fetch(url);

    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data.error || 'Ошибка получения данных.'
        );
    }

    return data;
}


function showNotification(message) {
    notification.textContent = message;
    notification.classList.remove('hidden');

    clearTimeout(notificationTimer);

    notificationTimer = setTimeout(() => {
        notification.classList.add('hidden');
    }, 3500);
}


function formatDate(dateString) {
    const date = new Date(`${dateString}T12:00:00`);

    return date.toLocaleDateString('ru-RU', {
        weekday: 'short',
        day: 'numeric',
        month: 'short'
    });
}


function getWeatherIcon(icon) {
    return `https://openweathermap.org/img/wn/${encodeURIComponent(icon)}@2x.png`;
}


// ==========================================
// Загрузка списка городов
// ==========================================

async function init() {
    try {
        cities = await fetchJSON(API.cities);

        renderCities();

        // Выбираем первый город для графика
        if (cities.length > 0) {
            selectCity(cities[0]);
        }

        // Загружаем погоду
        await refreshAllWeather();

        // Обновление каждые 10 минут
        setInterval(refreshAllWeather, REFRESH_INTERVAL);

    } catch (error) {
        weatherGrid.textContent = 'Не удалось загрузить приложение.';
        showNotification(error.message);
    }
}


// ==========================================
// Получение текущей погоды
// ==========================================

async function getWeather(city) {
    const params = new URLSearchParams({
        lat: city.lat,
        lon: city.lon
    });

    return await fetchJSON(`${API.weather}?${params}`);
}


// ==========================================
// Обновление погоды всех городов
// ==========================================

async function refreshAllWeather() {

    const uniqueCities = [
        ...new Map(
            [...cities, ...favorites].map(
                city => [cityId(city), city]
            )
        ).values()
    ];

    await Promise.all(
        uniqueCities.map(async city => {
            try {
                const data = await getWeather(city);

                weatherData[cityId(city)] = data;

            } catch (error) {
                console.error(
                    `Ошибка погоды для ${city.name}:`,
                    error
                );

                weatherData[cityId(city)] = {
                    error: error.message
                };
            }
        })
    );

    renderCities();

    lastUpdate.textContent =
        'Обновлено: ' +
        new Date().toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit'
        });
}


// ==========================================
// Создание погодной карточки
// ==========================================

function createWeatherCard(city) {

    const card = document.createElement('article');

    card.className = 'weather-card';
    card.dataset.city = city.name;

    if (
        selectedCity &&
        cityId(selectedCity) === cityId(city)
    ) {
        card.classList.add('active');
    }

    card.addEventListener('click', () => {
        selectCity(city);
    });

    const data = weatherData[cityId(city)];

    const top = document.createElement('div');
    top.className = 'card-top';

    const title = document.createElement('div');

    const cityName = document.createElement('div');
    cityName.className = 'city-name';
    cityName.textContent = city.name;

    const country = document.createElement('div');
    country.className = 'city-country';
    country.textContent = city.country || '';

    title.append(cityName, country);

    const star = document.createElement('button');
    star.className = 'favorite-button';

    star.type = 'button';
    star.textContent = isFavorite(city) ? '★' : '☆';

    if (isFavorite(city)) {
        star.classList.add('active');
    }

    star.title = 'Добавить или удалить из избранного';

    star.addEventListener('click', event => {
        event.stopPropagation();
        toggleFavorite(city);
    });

    top.append(title, star);
    card.appendChild(top);

    // Обработка ошибки API
    if (!data) {
        const loading = document.createElement('p');
        loading.className = 'card-error';
        loading.textContent = 'Загрузка погоды...';
        card.appendChild(loading);

        return card;
    }

    if (data.error) {
        const error = document.createElement('p');
        error.className = 'card-error';
        error.textContent = data.error;
        card.appendChild(error);

        return card;
    }

    // Температура
    const temperature = document.createElement('div');
    temperature.className = 'temperature';
    temperature.textContent = `${data.temp}°`;

    // Описание погоды
    const description = document.createElement('div');
    description.className = 'weather-description';

    const icon = document.createElement('img');
    icon.className = 'weather-icon';
    icon.src = getWeatherIcon(data.icon);
    icon.alt = data.description;

    const descriptionText = document.createElement('span');
    descriptionText.textContent = data.description;

    description.append(icon, descriptionText);

    // Дополнительные параметры
    const details = document.createElement('div');
    details.className = 'weather-details';

    const items = [
        ['Влажность', `${data.humidity}%`],
        ['Ветер', `${data.wind_speed} м/с`],
        ['Ощущается', `${data.feels_like}°`]
    ];

    items.forEach(([label, value]) => {

        const item = document.createElement('div');
        item.className = 'detail-item';

        const itemLabel = document.createElement('span');
        itemLabel.textContent = label;

        const itemValue = document.createElement('strong');
        itemValue.textContent = value;

        item.append(itemLabel, itemValue);
        details.appendChild(item);
    });

    card.append(
        temperature,
        description,
        details
    );

    return card;
}


// ==========================================
// Отображение карточек
// ==========================================

function renderCities() {

    weatherGrid.replaceChildren();

    if (cities.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'empty-message';
        empty.textContent = 'Добавьте город через поиск.';
        weatherGrid.appendChild(empty);
    }

    cities.forEach(city => {
        weatherGrid.appendChild(
            createWeatherCard(city)
        );
    });

    renderFavorites();
}


function renderFavorites() {

    favoritesGrid.replaceChildren();

    favoritesSection.classList.toggle(
        'hidden',
        favorites.length === 0
    );

    favorites.forEach(city => {
        favoritesGrid.appendChild(
            createWeatherCard(city)
        );
    });
}


// ==========================================
// Избранное
// ==========================================

function toggleFavorite(city) {

    const id = cityId(city);

    if (isFavorite(city)) {

        favorites = favorites.filter(
            item => cityId(item) !== id
        );

        showNotification('Город удалён из избранного.');

    } else {

        favorites.push({
            name: city.name,
            country: city.country,
            lat: city.lat,
            lon: city.lon
        });

        showNotification('Город добавлен в избранное.');
    }

    saveFavorites();
    renderCities();

    // Загружаем погоду для нового избранного города
    if (isFavorite(city) && !weatherData[id]) {
        getWeather(city)
            .then(data => {
                weatherData[id] = data;
                renderCities();
            })
            .catch(error => {
                weatherData[id] = { error: error.message };
                renderCities();
            });
    }
}


// ==========================================
// Выбор города и загрузка графика
// ==========================================

async function selectCity(city) {

    selectedCity = city;

    forecastCity.textContent = city.name;

    renderCities();

    await loadForecast(city);
}


// ==========================================
// Получение прогноза на 5 дней
// ==========================================

async function loadForecast(city) {

    chartLoading.classList.remove('hidden');

    try {

        const params = new URLSearchParams({
            lat: city.lat,
            lon: city.lon
        });

        const data = await fetchJSON(
            `${API.forecast}?${params}`
        );

        // Не показываем график другого города,
        // если пользователь уже выбрал следующий
        if (
            !selectedCity ||
            cityId(selectedCity) !== cityId(city)
        ) {
            return;
        }

        renderChart(data);

    } catch (error) {

        showNotification(
            `Ошибка прогноза: ${error.message}`
        );

    } finally {

        if (
            selectedCity &&
            cityId(selectedCity) === cityId(city)
        ) {
            chartLoading.classList.add('hidden');
        }
    }
}


// ==========================================
// Построение графика Chart.js
// ==========================================

function renderChart(data) {

    const labels = data.map(item => {
        return formatDate(item.date);
    });

    const minTemps = data.map(item => item.min);
    const maxTemps = data.map(item => item.max);

    const context = document
        .getElementById('weatherChart')
        .getContext('2d');

    if (weatherChart) {
        weatherChart.destroy();
    }

    weatherChart = new Chart(context, {

        type: 'line',

        data: {
            labels: labels,

            datasets: [

                {
                    label: 'Минимальная температура',

                    data: minTemps,

                    borderColor: '#a9b5b1',

                    backgroundColor: 'rgba(169, 181, 177, 0.08)',

                    borderWidth: 3,

                    pointRadius: 5,

                    pointHoverRadius: 8,

                    tension: 0.4,

                    fill: false
                },

                {
                    label: 'Максимальная температура',

                    data: maxTemps,

                    borderColor: '#d7a16d',

                    backgroundColor: 'rgba(215, 161, 109, 0.08)',

                    borderWidth: 3,

                    pointRadius: 5,

                    pointHoverRadius: 8,

                    tension: 0.4,

                    fill: false
                }

            ]
        },

        options: {

            responsive: true,

            maintainAspectRatio: false,

            interaction: {
                intersect: false,
                mode: 'index'
            },

            plugins: {

                legend: {
                    display: false
                },

                tooltip: {
                    backgroundColor: '#1b2940',
                    titleColor: '#ffffff',
                    bodyColor: '#cbd5e1',
                    padding: 12,

                    callbacks: {
                        label: context => {
                            return `${context.dataset.label}: ${context.parsed.y}°C`;
                        }
                    }
                }

            },

            scales: {

                x: {
                    grid: {
                        display: false
                    },

                    ticks: {
                        color: '#94a3b8'
                    }
                },

                y: {
                    grid: {
                        color: 'rgba(220, 225, 210, 0.07)'
                    },

                    ticks: {
                        color: '#94a3b8',

                        callback: value => `${value}°`
                    }
                }

            }

        }

    });

}


// ==========================================
// Поиск города
// ==========================================

searchForm.addEventListener('submit', async event => {

    event.preventDefault();

    const query = citySearch.value.trim();

    if (!query) {
        showNotification('Введите название города.');
        return;
    }

    const button = document.getElementById('searchButton');

    button.disabled = true;
    button.textContent = 'Поиск...';

    searchResults.replaceChildren();

    try {

        const params = new URLSearchParams({
            q: query
        });

        const results = await fetchJSON(
            `${API.search}?${params}`
        );

        if (results.length === 0) {
            showNotification('Город не найден.');
            return;
        }

        results.forEach(city => {

            const resultButton = document.createElement('button');

            resultButton.type = 'button';
            resultButton.className = 'search-result';

            const name = document.createElement('strong');
            name.textContent = city.name;

            const location = document.createElement('small');

            location.textContent = [
                city.state,
                city.country
            ].filter(Boolean).join(', ');

            resultButton.append(name, ' ', location);

            resultButton.addEventListener('click', () => {
                addCity(city);
            });

            searchResults.appendChild(resultButton);

        });

    } catch (error) {

        showNotification(error.message);

    } finally {

        button.disabled = false;
        button.textContent = 'Найти';

    }

});


// ==========================================
// Добавление найденного города
// ==========================================

async function addCity(city) {

    const newCity = {
        name: city.name,
        country: city.country,
        lat: Number(city.lat),
        lon: Number(city.lon)
    };

    const exists = [...cities, ...favorites].some(
        item => cityId(item) === cityId(newCity)
    );

    if (exists) {
        showNotification('Этот город уже добавлен.');
        searchResults.replaceChildren();
        citySearch.value = '';
        return;
    }

    cities.push(newCity);

    weatherData[cityId(newCity)] = null;

    searchResults.replaceChildren();
    citySearch.value = '';

    renderCities();

    showNotification(
        `${newCity.name} добавлен в список городов.`
    );

    await refreshAllWeather();

    selectCity(newCity);
}


// ==========================================
// Закрытие результатов поиска
// ==========================================

document.addEventListener('click', event => {

    if (
        !searchForm.contains(event.target) &&
        !searchResults.contains(event.target)
    ) {
        searchResults.replaceChildren();
    }

});


// ==========================================
// Запуск приложения
// ==========================================

init();