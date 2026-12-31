
import os
import requests

from flask import Flask, render_template, request, jsonify

app = Flask(__name__)

# API-ключ OpenWeatherMap
API_KEY = os.environ.get("OPENWEATHER_API_KEY", "")

BASE_URL = 'https://api.openweathermap.org/data/2.5'
GEO_URL = 'https://api.openweathermap.org/geo/1.0'

# Стандартные города
DEFAULT_CITIES = [
    {
        'name': 'Москва',
        'country': 'RU',
        'lat': 55.7558,
        'lon': 37.6173
    },
    {
        'name': 'Санкт-Петербург',
        'country': 'RU',
        'lat': 59.9343,
        'lon': 30.3351
    },
    {
        'name': 'Сочи',
        'country': 'RU',
        'lat': 43.5855,
        'lon': 39.7231
    },
    {
        'name': 'Казань',
        'country': 'RU',
        'lat': 55.7961,
        'lon': 49.1064
    }
]


def api_request(url, params):
    """Отправляет запрос к OpenWeatherMap с обработкой ошибок."""

    if not API_KEY or API_KEY == 'YOUR_API_KEY_HERE':
        raise ValueError('Необходимо указать API-ключ OpenWeatherMap.')

    params['appid'] = API_KEY
    params['units'] = 'metric'
    params['lang'] = 'ru'

    try:
        response = requests.get(
            url,
            params=params,
            timeout=10
        )

        response.raise_for_status()
        return response.json()

    except requests.exceptions.Timeout:
        raise RuntimeError('Превышено время ожидания API.')

    except requests.exceptions.HTTPError:
        if response.status_code == 401:
            raise RuntimeError('Неверный API-ключ.')
        elif response.status_code == 404:
            raise RuntimeError('Город не найден.')
        elif response.status_code == 429:
            raise RuntimeError('Превышен лимит запросов API.')

        raise RuntimeError('Ошибка сервера погоды.')

    except requests.exceptions.RequestException:
        raise RuntimeError('Не удалось подключиться к OpenWeatherMap.')


@app.route('/')
def index():
    """Главная страница."""
    return render_template('index.html')


@app.route('/api/cities')
def cities():
    """Возвращает список стандартных городов."""
    return jsonify(DEFAULT_CITIES)


@app.route('/api/weather')
def current_weather():
    """Получает текущую погоду по координатам."""

    try:
        lat = float(request.args.get('lat'))
        lon = float(request.args.get('lon'))

        data = api_request(
            f'{BASE_URL}/weather',
            {
                'lat': lat,
                'lon': lon
            }
        )

        result = {
            'name': data['name'],
            'country': data['sys']['country'],
            'temp': round(data['main']['temp']),
            'feels_like': round(data['main']['feels_like']),
            'humidity': data['main']['humidity'],
            'wind_speed': data['wind']['speed'],
            'description': data['weather'][0]['description'],
            'icon': data['weather'][0]['icon']
        }

        return jsonify(result)

    except (ValueError, TypeError):
        return jsonify({
            'error': 'Некорректные координаты города.'
        }), 400

    except RuntimeError as error:
        return jsonify({'error': str(error)}), 503


@app.route('/api/forecast')
def forecast():
    """Получает прогноз погоды на 5 дней."""

    try:
        lat = float(request.args.get('lat'))
        lon = float(request.args.get('lon'))

        data = api_request(
            f'{BASE_URL}/forecast',
            {
                'lat': lat,
                'lon': lon
            }
        )

        # Группируем прогноз по календарным дням
        daily = {}

        for item in data['list']:
            date = item['dt_txt'].split(' ')[0]

            if date not in daily:
                daily[date] = {
                    'min': item['main']['temp_min'],
                    'max': item['main']['temp_max']
                }

            daily[date]['min'] = min(
                daily[date]['min'],
                item['main']['temp_min']
            )

            daily[date]['max'] = max(
                daily[date]['max'],
                item['main']['temp_max']
            )

        result = []

        for date, temperatures in list(daily.items())[:5]:
            result.append({
                'date': date,
                'min': round(temperatures['min']),
                'max': round(temperatures['max'])
            })

        return jsonify(result)

    except (ValueError, TypeError):
        return jsonify({
            'error': 'Некорректные координаты города.'
        }), 400

    except RuntimeError as error:
        return jsonify({'error': str(error)}), 503


@app.route('/api/search')
def search_city():
    """Ищет города через OpenWeatherMap Geocoding API."""

    query = request.args.get('q', '').strip()

    if not query:
        return jsonify({
            'error': 'Введите название города.'
        }), 400

    try:
        data = api_request(
            f'{GEO_URL}/direct',
            {
                'q': query,
                'limit': 5
            }
        )

        result = []

        for city in data:
            result.append({
                'name': city['name'],
                'country': city['country'],
                'state': city.get('state', ''),
                'lat': city['lat'],
                'lon': city['lon']
            })

        return jsonify(result)

    except RuntimeError as error:
        return jsonify({'error': str(error)}), 503


@app.errorhandler(404)
def not_found(error):
    return jsonify({'error': 'Маршрут не найден.'}), 404


@app.errorhandler(500)
def server_error(error):
    return jsonify({'error': 'Внутренняя ошибка сервера.'}), 500


if __name__ == '__main__':
    app.run(
        host='127.0.0.1',
        port=5000,
        debug=True
    )
