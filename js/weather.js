(function () {
    const CITY = 'Ahmedabad';
    const LATITUDE = 23.0225;
    const LONGITUDE = 72.5714;
    const weatherCodes = {
        0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy',
        45: 'Foggy', 48: 'Foggy', 51: 'Light drizzle', 61: 'Rain',
        63: 'Rain', 65: 'Heavy rain', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers',
        95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm'
    };

    function mountWeather(text) {
        let chip = document.querySelector('.weather-chip');
        if (!chip) {
            chip = document.createElement('span');
            chip.className = 'weather-chip';
            const target = document.querySelector('.header-actions') || document.querySelector('.topbar') || document.querySelector('.citizen-nav') || document.querySelector('.topnav');
            if (target) target.appendChild(chip);
        }
        chip.innerHTML = `<i class="ti ti-temperature"></i><span>${text}</span>`;
        chip.title = `Live weather for ${CITY}`;
    }

    mountWeather('Weather loading…');
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${LATITUDE}&longitude=${LONGITUDE}&current=temperature_2m,relative_humidity_2m,weather_code&timezone=Asia%2FKolkata`)
        .then(response => response.ok ? response.json() : Promise.reject())
        .then(data => {
            const current = data.current || {};
            const description = weatherCodes[current.weather_code] || 'Current conditions';
            mountWeather(`${CITY} ${Math.round(current.temperature_2m)}°C · ${description}`);
        })
        .catch(() => mountWeather(`${CITY} · Weather unavailable`));
})();
