let allHospitalsData = [];
let hospitalsData = [];
let map = null;
let markers = [];

// Initialize map on page load
document.addEventListener("DOMContentLoaded", () => {
    // Default to a generic view
    map = L.map('map').setView([20.5937, 78.9629], 5); // Default to India roughly
    
    // Switch to a premium "Dark Mode" tile layer (100% Free! No API Key!)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 20
    }).addTo(map);
});

function handleEnter(e) {
    if (e.key === 'Enter') search();
}

function clearMap() {
    markers.forEach(m => map.removeLayer(m));
    markers = [];
}

const customIcon = L.icon({
    iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41]
});

const bestIcon = L.icon({
    iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41]
});

function useMyLocation() {
    if ("geolocation" in navigator) {
        document.getElementById("results").innerHTML = "";
        document.getElementById("loading").classList.remove("hidden");
        document.getElementById("bestBtn").classList.add("hidden");

        navigator.geolocation.getCurrentPosition((position) => {
            const lat = position.coords.latitude;
            const lon = position.coords.longitude;
            // set input field to placeholder to show something is happening
            document.getElementById("city").value = "Current Location";
            
            fetchHospitals({lat: lat, lon: lon});
        }, (error) => {
            document.getElementById("loading").classList.add("hidden");
            alert("Error getting location. Please check your browser permissions.");
        });
    } else {
        alert("Geolocation is not supported by your browser");
    }
}

function search() {
    const city = document.getElementById("city").value.trim();
    if(!city) return;

    document.getElementById("results").innerHTML = "";
    document.getElementById("loading").classList.remove("hidden");
    document.getElementById("bestBtn").classList.add("hidden");

    fetchHospitals({city: city});
}

function fetchHospitals(payload) {
    fetch("/search", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(payload)
    })
    .then(res => res.json())
    .then(data => {
        document.getElementById("loading").classList.add("hidden");
        
        // Ensure data exists
        if(!data.hospitals || data.hospitals.length === 0) {
            document.getElementById("results").innerHTML = `<div class="empty-state"><p>No hospitals found nearby. Try another search.</p></div>`;
            document.getElementById("filters").classList.add("hidden");
            clearMap();
            return;
        }

        allHospitalsData = data.hospitals;
        const coords = data.city_coords;
        
        // Update Map Center
        map.setView([coords.lat, coords.lon], 13);
        
        // Unhide filters
        document.getElementById("filters").classList.remove("hidden");
        
        // Render
        applyFilters();
    })
    .catch(err => {
        console.error(err);
        document.getElementById("loading").classList.add("hidden");
        document.getElementById("results").innerHTML = `<div class="empty-state"><p>Error fetching data. Please try again.</p></div>`;
    });
}

function applyFilters() {
    const speciality = document.getElementById("filter-speciality").value;
    const reqEmergency = document.getElementById("filter-emergency").checked;
    const reqWheelchair = document.getElementById("filter-wheelchair").checked;

    const reqHelipad = document.getElementById("filter-helipad").checked;

    hospitalsData = allHospitalsData.filter(h => {
        // Speciality Filter
        if (speciality !== "All") {
            const spec = (h.speciality || "").toLowerCase();
            if(!spec.includes(speciality.toLowerCase())) return false;
        }
        
        // Emergency Filter
        if (reqEmergency && h.emergency !== "Yes") return false;

        // Wheelchair Filter
        if (reqWheelchair && h.wheelchair !== "yes") return false;
        
        // Helipad Filter
        if (reqHelipad && h.helipad !== "yes") return false;

        return true;
    });

    renderHospitals();
}

function renderHospitals() {
    clearMap();
    let output = "";

    if(hospitalsData.length === 0) {
        document.getElementById("results").innerHTML = `<div class="empty-state"><p>No hospitals match your exact filters.</p></div>`;
        document.getElementById("bestBtn").classList.add("hidden");
        return;
    }
        
        hospitalsData.forEach((h, index) => {
            // Compute Open Hours Badge
            let hoursDisplay = `🕒 ${h.opening_hours !== 'Not specified' ? h.opening_hours : 'Hours not listed'}`;
            if(h.opening_hours === "24/7" || h.emergency === "Yes") {
                hoursDisplay = `<span style="color: #10b981; font-weight: bold;">🟢 Open 24/7</span>`;
            } else if(h.opening_hours !== 'Not specified') {
                hoursDisplay = `🕒 ${h.opening_hours}`;
            }

            // Build rich popup
            const markerPopup = `
                <div style="font-family: 'Inter', sans-serif; min-width: 150px;">
                    <b style="font-size: 1.1rem; color: #1e293b;">${h.name} ${h.gov_verified ? '🛡️' : ''}</b><br>
                    <span style="color: #64748b; font-size: 0.85rem;">${h.facility_type === 'Hospital' ? '🏥 Hospital' : '🏥 Clinic'} | Op: ${h.operator}</span><br>
                    <span style="color: #64748b; font-size: 0.9rem;">${h.distance} km away</span><br>
                    <div style="margin: 5px 0;">⭐ ${h.rating} &nbsp; | &nbsp; 🛏️ ${h.capacity !== 'Unknown' ? h.capacity + ' beds' : 'N/A'}</div>
                    ${h.emergency === "Yes" ? '<div style="color:#ef4444; font-weight: bold; font-size:0.85rem; margin-bottom:4px;">🚨 24/7 Emergency</div>' : ''}
                    <div style="font-size: 0.85rem; color: #475569; margin-bottom:4px;">📞 ${h.phone !== "Not Available" ? `<a href="tel:${h.phone}" style="color: #475569; text-decoration: none;">${h.phone}</a>` : 'No phone listed'}</div>
                    <div style="font-size: 0.85rem; color: #475569; margin-bottom:4px;">🩺 Speciality: ${h.speciality}</div>
                    ${h.gov_verified ? '<div style="font-size: 0.85rem; color: #3b82f6; margin-bottom:4px; font-weight:bold;">🛡️ Govt. Verified Tracker</div>' : ''}
                    ${h.helipad === 'yes' ? '<div style="font-size: 0.85rem; color: #10b981; margin-bottom:10px;">🚁 Helipad Available</div>' : '<div style="margin-bottom:10px;"></div>'}
                    <div style="display: flex; gap: 10px;">
                        <a href="https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lon}" target="_blank" style="font-size: 0.85rem; background: #3b82f6; color: white; padding: 4px 8px; border-radius: 4px; text-decoration: none;">Directions ↗</a>
                        ${h.website ? `<a href="${h.website.startsWith('http') ? h.website : 'http://' + h.website}" target="_blank" style="font-size: 0.85rem; background: #64748b; color: white; padding: 4px 8px; border-radius: 4px; text-decoration: none;">Website</a>` : ''}
                    </div>
                </div>
            `;

            // Add Marker
            const marker = L.marker([h.lat, h.lon], {icon: customIcon}).addTo(map)
                .bindPopup(markerPopup);
            
            markers.push(marker);

            // Add Sidebar Card
            output += `
            <div class="hospital-card" onclick="focusHospital(${index})" id="card-${index}">
                <div class="card-header">
                    <h3>${h.name} ${h.gov_verified ? '<span title="Govt. Verified" style="color:#3b82f6; font-size: 1.2rem;">🛡️</span>' : ''}</h3>
                    <div class="rating-badge">⭐ ${h.rating}</div>
                </div>
                
                <div style="font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">${h.facility_type === 'Hospital' ? '🏥 Hospital' : '🏥 Clinic'} ${h.operator !== 'Unknown Operator' ? '| Op: ' + h.operator : ''}</div>
                
                ${h.emergency === "Yes" ? '<div class="emergency-badge">🚨 24/7 Emergency</div>' : ''}
                <div class="emergency-badge" style="background: rgba(59, 130, 246, 0.2); color: #3b82f6; margin-left: ${h.emergency === 'Yes' ? '5px' : '0'};">🩺 ${h.speciality}</div>
                ${h.helipad === "yes" ? '<div class="emergency-badge" style="background: rgba(16, 185, 129, 0.2); color: #10b981; margin-left: 5px;">🚁 Helipad</div>' : ''}
                
                <div class="card-details" style="margin-top: 10px;">
                    <div class="distance">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
                        <span>${h.distance} km away</span>
                    </div>
                </div>

                <div class="extra-details">
                    <p class="address">📍 ${h.address}</p>
                    <p class="phone">📞 ${h.phone !== "Not Available" ? `<a href="tel:${h.phone}" style="color:var(--text-primary);">${h.phone}</a>` : 'No phone listed'}</p>
                    <p class="hours">${hoursDisplay}</p>
                    <p class="accessibility">♿ ${h.wheelchair === 'yes' ? 'Wheelchair Accessible' : (h.wheelchair === 'no' ? 'Not Accessible' : 'Accessibility Unknown')}</p>
                    ${h.insurance !== 'Unknown' ? `<p class="accessibility" style="color:#d97706;">🛡️ Insurance: ${h.insurance}</p>` : ''}
                    
                    <div style="margin-top: 15px; display: flex; gap: 10px;">
                        <a href="https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lon}" target="_blank" class="primary-btn map-btn" onclick="event.stopPropagation()">🚗 Get Directions</a>
                        ${h.website ? `<a href="${h.website.startsWith('http') ? h.website : 'http://' + h.website}" target="_blank" class="website-link" onclick="event.stopPropagation()" style="margin-top:0;">🌐 Website</a>` : ''}
                    </div>
                </div>
            </div>`;
        });

        document.getElementById("results").innerHTML = output;
        document.getElementById("bestBtn").classList.remove("hidden");
        
        // Adjust map bounds to fit all markers
        if (markers.length > 0) {
            const group = new L.featureGroup(markers);
            map.fitBounds(group.getBounds().pad(0.1));
        }
}

function focusHospital(index) {
    const h = hospitalsData[index];
    map.setView([h.lat, h.lon], 16);
    markers[index].openPopup();
    
    // Reset all cards styling
    document.querySelectorAll('.hospital-card').forEach(c => c.classList.remove('best-match'));
    document.getElementById(`card-${index}`).classList.add('best-match');
}

function findBest() {
    if (hospitalsData.length === 0) return;

    // For a good cause: The absolute best hospital in a crisis is the CLOSEST one that has a 24/7 EMERGENCY room.
    let bestIndex = 0;
    let best = null;
    
    // First, try to find the closest one with an emergency room
    for(let i=0; i<hospitalsData.length; i++) {
        if(hospitalsData[i].emergency === "Yes") {
            if(!best || hospitalsData[i].distance < best.distance) {
                best = hospitalsData[i];
                bestIndex = i;
            }
        }
    }

    // If no hospital has emergency="Yes" data listed, just pick the absolute closest one available.
    if(!best) {
        best = hospitalsData[0];
        bestIndex = 0;
        for(let i=1; i<hospitalsData.length; i++) {
            if(hospitalsData[i].distance < best.distance) {
                best = hospitalsData[i];
                bestIndex = i;
            }
        }
    }

    // Change marker color to Green
    markers[bestIndex].setIcon(bestIcon);
    
    // Scroll to it
    const cardRect = document.getElementById(`card-${bestIndex}`);
    cardRect.scrollIntoView({ behavior: 'smooth' });
    
    // Focus map and card
    focusHospital(bestIndex);
}