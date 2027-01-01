import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
Heart, X, Search, SlidersHorizontal, MapPin, Bookmark,
Compass, Crown, UserRound, ChevronRight, Sparkles,
RotateCcw, Map, Navigation, RefreshCw, ArrowUpRight, Clock,
ShieldCheck, ArrowLeft, FileText, LogOut
} from 'lucide-react';
import {
MapContainer, TileLayer, CircleMarker, Popup, useMap
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { findNearbyRestaurants, supabase } from './lib/supabase';
import './style.css';

const cuisines = [
'All','Thai','Japanese','Chinese','Korean','Indian','Italian','French',
'Vietnamese','Mexican','American','British','Spanish','Greek','Turkish',
'Middle Eastern','Mediterranean','Indonesian','Malaysian','Filipino',
'Singaporean','Seafood','BBQ','Pizza','Burgers','Cafe','Bakery',
'Vegetarian','Vegan','Healthy','Other'
];

const fallbackImages = [
'https://images.pexels.com/photos/11236819/pexels-photo-11236819.jpeg?auto=compress&cs=tinysrgb&w=1200',
'https://images.pexels.com/photos/10135116/pexels-photo-10135116.jpeg?auto=compress&cs=tinysrgb&w=1200',
'https://images.pexels.com/photos/14590691/pexels-photo-14590691.jpeg?auto=compress&cs=tinysrgb&w=1200',
'https://images.pexels.com/photos/12804574/pexels-photo-12804574.jpeg?auto=compress&cs=tinysrgb&w=1200',
'https://images.pexels.com/photos/11288967/pexels-photo-11288967.jpeg?auto=compress&cs=tinysrgb&w=1200',
'https://images.pexels.com/photos/8993326/pexels-photo-8993326.jpeg?auto=compress&cs=tinysrgb&w=1200',
'https://images.pexels.com/photos/5865153/pexels-photo-5865153.jpeg?auto=compress&cs=tinysrgb&w=1200',
'https://images.pexels.com/photos/17894208/pexels-photo-17894208.jpeg?auto=compress&cs=tinysrgb&w=1200'
];

const demoRestaurants = [
{id:'r1',name:'Sora Sushi',cuisine:'Japanese',price:2,rating:4.8,area:'Sukhumvit, Bangkok',description:'Fresh sushi, crisp tempura and a calm contemporary dining room.',tags:['Sushi','Date night','Fresh'],image:fallbackImages[3],lat:13.7367,lon:100.5601},
{id:'r2',name:'Trattoria Luna',cuisine:'Italian',price:3,rating:4.7,area:'Thong Lo, Bangkok',description:'Handmade pasta, wood-fired flavours and an intimate atmosphere.',tags:['Pasta','Cozy','Date night'],image:fallbackImages[0],lat:13.7300,lon:100.5820},
{id:'r3',name:'Bangkok Smokehouse',cuisine:'BBQ',price:2,rating:4.6,area:'Ekkamai, Bangkok',description:'Slow-cooked comfort food with bold sauces and generous sides.',tags:['BBQ','Casual','Groups'],image:fallbackImages[1],lat:13.7240,lon:100.5850},
{id:'r4',name:'Mali Thai Kitchen',cuisine:'Thai',price:1,rating:4.9,area:'Ari, Bangkok',description:'A modern take on Thai favourites with bright herbs and local ingredients.',tags:['Thai','Local favourite','Spicy'],image:fallbackImages[0],lat:13.7790,lon:100.5440},
{id:'r5',name:'Little Seoul',cuisine:'Korean',price:2,rating:4.5,area:'Phrom Phong, Bangkok',description:'Korean comfort classics, sizzling plates and shareable dishes.',tags:['Korean','Groups','Comfort food'],image:fallbackImages[1],lat:13.7300,lon:100.5690},
{id:'r6',name:'Green Table',cuisine:'Healthy',price:2,rating:4.6,area:'Silom, Bangkok',description:'Seasonal bowls, fresh juices and satisfying plant-forward plates.',tags:['Healthy','Vegetarian','Lunch'],image:fallbackImages[2],lat:13.7280,lon:100.5340},
{id:'r7',name:'The Brunch Club',cuisine:'Cafe',price:2,rating:4.4,area:'Ari, Bangkok',description:'All-day brunch, excellent coffee and relaxed weekend energy.',tags:['Brunch','Coffee','Cafe'],image:fallbackImages[2],lat:13.7800,lon:100.5450},
{id:'r8',name:'Nori & Rice',cuisine:'Japanese',price:1,rating:4.5,area:'On Nut, Bangkok',description:'Affordable Japanese rice bowls, ramen and quick favourites.',tags:['Ramen','Affordable','Quick bite'],image:fallbackImages[3],lat:13.7050,lon:100.6010}
];

const read = (key, fallback) => {
try {
return JSON.parse(localStorage.getItem(key)) ?? fallback;
} catch {
return fallback;
}
};

function getDistance(lat1,lon1,lat2,lon2) {
const R=6371;
const dLat=(lat2-lat1)*Math.PI/180;
const dLon=(lon2-lon1)*Math.PI/180;
const a=Math.sin(dLat/2)**2+
Math.cos(lat1*Math.PI/180)*
Math.cos(lat2*Math.PI/180)*
Math.sin(dLon/2)**2;
return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}

function detectCuisine(type='',name='') {
const text=`${type} ${name}`.toLowerCase();
const keywords={
Japanese:['japanese','sushi','ramen','izakaya','sashimi'],
Chinese:['chinese','dim sum','dumpling','sichuan','cantonese'],
Korean:['korean','kimchi'],
Thai:['thai','pad thai','tom yum'],
Indian:['indian','curry','tandoori','biryani'],
Italian:['italian','pizza','pasta','trattoria'],
French:['french','brasserie'],
Vietnamese:['vietnamese','pho','banh mi'],
Mexican:['mexican','taco','burrito'],
American:['american','burger','steakhouse'],
British:['british','fish and chips'],
Spanish:['spanish','tapas'],
Greek:['greek','gyro'],
Turkish:['turkish','kebab'],
Indonesian:['indonesian','nasi goreng'],
Malaysian:['malaysian','nasi lemak'],
Filipino:['filipino'],
Singaporean:['singaporean'],
Seafood:['seafood','fish restaurant'],
BBQ:['bbq','barbecue','barbeque'],
Pizza:['pizza'],
Burgers:['burger'],
Cafe:['cafe','coffee shop'],
Bakery:['bakery','patisserie'],
Vegetarian:['vegetarian'],
Vegan:['vegan'],
Healthy:['healthy','salad']
};

for(const [cuisine,terms] of Object.entries(keywords)) {
if(terms.some(term=>text.includes(term))) return cuisine;
}
return 'Other';
}

function convertOsmRestaurant(r,index,userLat,userLon) {
const lat=r.lat??r.latitude;
const lon=r.lon??r.longitude;
const rawCuisine=String(r.cuisine||'');
const category=String(r.category||'restaurant').replaceAll('_',' ');
const detectedCuisine=detectCuisine(rawCuisine,r.name||'');

return {
id:String(r.id),
name:r.name,
cuisine:detectedCuisine==='Other'&&!rawCuisine?category:detectedCuisine,
category,
price:null,
rating:typeof r.rating==='number'&&r.rating>0?r.rating:null,
reviewCount:typeof r.reviewCount==='number'&&r.reviewCount>0?r.reviewCount:null,
area:r.address||'Address unavailable',
description:'Discover this nearby place with FoodieFind. Restaurant details come from OpenStreetMap and may be incomplete.',
tags:['Nearby','OpenStreetMap'],
image:fallbackImages[index%fallbackImages.length],
lat,
lon,
distance:typeof lat==='number'&&typeof lon==='number'
?getDistance(userLat,userLon,lat,lon):null,
mapsUrl:r.mapsUrl||'',
openingHoursText:r.openingHoursText||null,
regularOpeningHours:null,
currentOpeningHours:null,
isOSM:true
};
}

function getHoursInfo(restaurant) {
if(restaurant?.isOSM) {
return {
openNow:null,
descriptions:restaurant.openingHoursText?[restaurant.openingHoursText]:[]
};
}

const current=restaurant?.currentOpeningHours;
const regular=restaurant?.regularOpeningHours;
const openNow=typeof current?.openNow==='boolean'?current.openNow:null;
const descriptions=current?.weekdayDescriptions?.length
?current.weekdayDescriptions
:regular?.weekdayDescriptions||[];

return {openNow,descriptions};
}

function priceLabel(price) {
return typeof price==='number'&&price>0?'฿'.repeat(price):'Price unavailable';
}

function ratingLabel(rating) {
return typeof rating==='number'&&rating>0?`★ ${rating.toFixed(1)}`:'Rating unavailable';
}

function OSMAttribution() {
return (
<p style={{fontSize:'12px',color:'#aaa',margin:'12px 0',lineHeight:1.6}}>
Map data ©{' '}
<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" style={{color:'#aaa',textDecoration:'underline'}}>
OpenStreetMap contributors
</a>
{' '}· Available under the{' '}
<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer" style={{color:'#aaa',textDecoration:'underline'}}>
Open Database Licence (ODbL)
</a>.
</p>
);
}

function RecenterMap({center}) {
const map=useMap();
useEffect(()=>{
if(center) map.setView(center,14);
},[center,map]);
return null;
}

function RestaurantMap({restaurants,userCoords,onSelect}) {
if(!userCoords) {
return (
<div className="map-placeholder">
<Map size={38}/>
<b>Find restaurants on the map</b>
<p>Allow location access to display nearby restaurants.</p>
</div>
);
}

const center=[userCoords.latitude,userCoords.longitude];

return (
<div className="restaurant-map">
<MapContainer center={center} zoom={14} scrollWheelZoom style={{height:'430px',width:'100%',borderRadius:'16px'}}>
<RecenterMap center={center}/>
<TileLayer
attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
/>
<CircleMarker center={center} radius={10} pathOptions={{color:'#fff',fillColor:'#2684ff',fillOpacity:1,weight:3}}>
<Popup>You are here</Popup>
</CircleMarker>
{restaurants.map(restaurant=>{
if(typeof restaurant.lat!=='number'||typeof restaurant.lon!=='number') return null;
return (
<CircleMarker key={restaurant.id} center={[restaurant.lat,restaurant.lon]} radius={8} pathOptions={{color:'#fff',fillColor:'#e85d75',fillOpacity:.95,weight:2}}>
<Popup>
<div style={{minWidth:'150px'}}>
<strong>{restaurant.name}</strong>
<p>{restaurant.cuisine}</p>
<p>{ratingLabel(restaurant.rating)}</p>
<button onClick={()=>onSelect(restaurant)}>View details</button>
</div>
</Popup>
</CircleMarker>
);
})}
</MapContainer>
</div>
);
}

function LegalSection({title,children}) {
return (
<section className="note-box">
<h2>{title}</h2>
{children}
</section>
);
}

/* AUTHENTICATION */

function AuthScreen({recovery=false, initialMode='login', onClose}) {
const [mode,setMode]=useState(recovery?'recovery':initialMode);
const [email,setEmail]=useState('');
const [password,setPassword]=useState('');
const [newPassword,setNewPassword]=useState('');
const [busy,setBusy]=useState(false);
const [message,setMessage]=useState('');
const [error,setError]=useState('');

const submit=async(e)=>{
e.preventDefault();
setBusy(true);
setError('');
setMessage('');

try {
if(mode==='recovery') {
if(newPassword.length<8) throw new Error('Password must be at least 8 characters.');
const {error}=await supabase.auth.updateUser({password:newPassword});
if(error) throw error;
setMessage('Password updated successfully. You can now continue.');
setNewPassword('');
return;
}

if(mode==='reset') {
const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin});
if(error) throw error;
setMessage('Password reset link sent. Check your email.');
return;
}

if(mode==='signup') {
const {data,error}=await supabase.auth.signUp({
email,
password,
options:{emailRedirectTo:window.location.origin}
});
if(error) throw error;
setMessage(!data.session
?'Account created! Please check your email to verify your account.'
:'Account created successfully!');
return;
}

const {error}=await supabase.auth.signInWithPassword({email,password});
if(error) throw error;

} catch(err) {
setError(err.message||'Something went wrong.');
} finally {
setBusy(false);
}
};

const title={
login:'Welcome back',
signup:'Create your account',
reset:'Reset your password',
recovery:'Choose a new password'
}[mode];

return (
<div className="app-shell" style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:'24px'}}>
<section className="plus-card" style={{width:'100%',maxWidth:'430px'}}>
{onClose && (
<button type="button" className="text-button" onClick={onClose}>
<ArrowLeft size={16}/> Back to Discover
</button>
)}
<div className="brand" style={{marginBottom:'28px'}}>FOODIE<span>FIND</span></div>
<h2>{title}</h2>
<p>Discover your next favourite restaurant.</p>

<form onSubmit={submit} style={{display:'grid',gap:'14px',marginTop:'24px'}}>
{mode!=='recovery'&&(
<input type="email" placeholder="Email address" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/>
)}

{(mode==='login'||mode==='signup')&&(
<input type="password" placeholder="Password (at least 8 characters)" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} required autoComplete={mode==='signup'?'new-password':'current-password'}/>
)}

{mode==='recovery'&&(
<input type="password" placeholder="New password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength={8} required autoComplete="new-password"/>
)}

<button className="primary full" disabled={busy}>
{busy?'Please wait…':mode==='login'?'Log in':mode==='signup'?'Create account':mode==='reset'?'Send reset link':'Update password'}
</button>
</form>

{error&&<p style={{color:'#ff7777'}}>{error}</p>}
{message&&<p>{message}</p>}

{!recovery&&(
<div style={{display:'grid',gap:'12px',marginTop:'20px'}}>
{mode==='login'&&<>
<button type="button" className="text-button" onClick={()=>{setMode('signup');setError('');setMessage('');}}>Don't have an account? Sign up</button>
<button type="button" className="text-button" onClick={()=>{setMode('reset');setError('');setMessage('');}}>Forgot password?</button>
</>}
{mode==='signup'&&(
<button type="button" className="text-button" onClick={()=>{setMode('login');setError('');setMessage('');}}>Already have an account? Log in</button>
)}
{mode==='reset'&&(
<button type="button" className="text-button" onClick={()=>{setMode('login');setError('');setMessage('');}}>Back to login</button>
)}
</div>
)}
</section>
</div>
);
}

/* MAIN APP */

function App() {
const [session,setSession]=useState(null);
const [isPlus,setIsPlus]=useState(false);
const [authLoading,setAuthLoading]=useState(true);
const [passwordRecovery,setPasswordRecovery]=useState(window.location.hash.includes('type=recovery'));
const [showAuth,setShowAuth]=useState(false);
const [authMode,setAuthMode]=useState('signup');

const [tab,setTab]=useState('Discover');
const [index,setIndex]=useState(0);
const [saved,setSaved]=useState([]);
const [liked,setLiked]=useState(()=>read('ff-liked',[]));
const [savedCache,setSavedCache]=useState([]);
const [savedLoading,setSavedLoading]=useState(true);
const [query,setQuery]=useState('');
const [cuisine,setCuisine]=useState('All');
const [maxPrice,setMaxPrice]=useState(3);
const [minRating,setMinRating]=useState(0);
const [filters,setFilters]=useState(false);
const [selected,setSelected]=useState(null);
const [location,setLocation]=useState('Location not set');
const [locationBusy,setLocationBusy]=useState(false);
const [toast,setToast]=useState('');
const [radius,setRadius]=useState(15000);
const [liveRestaurants,setLiveRestaurants]=useState([]);
const [hasSearched,setHasSearched]=useState(false);
const [searchError,setSearchError]=useState('');
const [userCoords,setUserCoords]=useState(null);
const [loggingOut,setLoggingOut]=useState(false);
const[checkoutBusy,setCheckoutBusy]=useState(false);
const [portalBusy,setPortalBusy]=useState(false);
const [deleteConfirm, setDeleteConfirm] = useState(false);
const [deleteBusy, setDeleteBusy] = useState(false);

async function handleDeleteAccount() {
if (!deleteConfirm) return;

setDeleteBusy(true);

try {
const { data, error } = await supabase.functions.invoke(
'delete-account',
{
body: { confirm: true },
}
);

if (error) throw error;
if (data?.error) throw new Error(data.error);

await supabase.auth.signOut();
window.location.reload();
} catch (error) {
alert(error.message || 'Unable to delete account. Please try again.');
} finally {
setDeleteBusy(false);
}
}

const pointerStart=useRef(null);
const restaurants=hasSearched?liveRestaurants:demoRestaurants;

const notify=message=>{
setToast(message);
window.clearTimeout(notify.timer);
notify.timer=window.setTimeout(()=>setToast(''),3500);
};

// Authentication session
useEffect(()=>{
let mounted=true;

async function initializeAuth() {
const {data,error}=await supabase.auth.getSession();
if(error) console.error('Session error:',error);

if(mounted) {
setSession(data?.session??null);
setAuthLoading(false);
}


}

initializeAuth();

const {data:{subscription}}=supabase.auth.onAuthStateChange((event,currentSession)=>{
if(!mounted) return;

setSession(currentSession);

if(event==='PASSWORD_RECOVERY') setPasswordRecovery(true);
if(event==='SIGNED_IN') setPasswordRecovery(false);

if(event==='SIGNED_OUT') {
setPasswordRecovery(false);
setIsPlus(false);
setSaved([]);
setSavedCache([]);
setSavedLoading(true);
setLiked(read('ff-liked',[]));
}
});

return ()=>{
mounted=false;
subscription.unsubscribe();
};
},[]);

// Check FoodieFind+ entitlement
useEffect(()=>{
let active=true;

async function loadSubscription() {
if(!session?.user) {
setIsPlus(false);
return;
}

const {data,error}=await supabase.rpc('get_my_is_plus');

if(!active) return;

if(error) {
console.error('Subscription check failed:',error);
setIsPlus(false);
return;
}

setIsPlus(data===true);
}

loadSubscription();
return ()=>{active=false;};
},[session?.user?.id]);

// Refresh Plus status after returning from Stripe Checkout.
// Refresh Plus status from Supabase.
useEffect(() => {
if (!session?.user?.id) {
setIsPlus(false);
return;
}

let active = true;

async function verifySubscription() {
const params = new URLSearchParams(window.location.search);
const checkoutStatus = params.get('subscription');

if (checkoutStatus === 'cancelled') {
notify('Checkout cancelled. No subscription was started.');
}

if (checkoutStatus === 'success') {
notify('Checkout complete. Confirming your FoodieFind+ subscription…');
}

// Allow the Stripe webhook time to update after checkout.
const attempts = checkoutStatus === 'success' ? 10 : 1;

for (let attempt = 0; attempt < attempts; attempt++) {
if (!active) return;

if (attempt > 0) {
await new Promise(resolve => setTimeout(resolve, 2000));
}

const { data, error } = await supabase.rpc('get_my_is_plus');

if (!active) return;

if (!error) {
setIsPlus(data === true);

if (checkoutStatus === 'success' && data === true) {
notify('Welcome to FoodieFind+!');
break;
}

if (checkoutStatus !== 'success' || data === true) {
break;
}
} else {
console.error('Unable to refresh Plus status:', error);
}
}

if (active && checkoutStatus) {
const url = new URL(window.location.href);
url.searchParams.delete('subscription');

window.history.replaceState(
{},
document.title,
url.pathname + url.search + url.hash
);
}
}

verifySubscription();

return () => {
active = false;
};
}, [session?.user?.id]);


// Load cloud saves and migrate old local saves.
useEffect(()=>{
let active=true;

async function loadSavedRestaurants() {
if(!session?.user?.id) {
setSaved([]);
setSavedCache([]);
setSavedLoading(false);
return;
}

setSavedLoading(true);

try {
const legacyIds=read('ff-saved',[]);
const legacyCache=read('ff-saved-restaurants',[]);

const legacyRestaurants=[...legacyCache,...demoRestaurants]
.filter((restaurant,i,arr)=>
legacyIds.some(id=>String(id)===String(restaurant.id)) &&
arr.findIndex(item=>String(item.id)===String(restaurant.id))===i
);

let migrationHadErrors=false;

for(const restaurant of legacyRestaurants) {
const {data,error}=await supabase.rpc('save_restaurant',{
p_restaurant_id:String(restaurant.id),
p_restaurant_data:restaurant
});

const result=Array.isArray(data)?data[0]:data;

if(error||!result?.success) {
migrationHadErrors=true;
console.warn('Could not migrate old saved restaurant:',restaurant.name,error||result?.error);
}
}

const {data,error}=await supabase
.from('saved_restaurants')
.select('restaurant_id,restaurant_data')
.eq('user_id',session.user.id)
.order('created_at',{ascending:false});

if(error) throw error;
if(!active) return;

const rows=data||[];

setSaved(rows.map(row=>String(row.restaurant_id)));
setSavedCache(rows.map(row=>({
...row.restaurant_data,
id:String(row.restaurant_id)
})));

if(!migrationHadErrors) {
localStorage.removeItem('ff-saved');
localStorage.removeItem('ff-saved-restaurants');
} else {
notify('Some older saves could not be migrated. Your original local data has been kept.');
}

} catch(error) {
console.error('Saved restaurants loading failed:',error);
if(active) notify(error.message||'Unable to load saved restaurants.');
} finally {
if(active) setSavedLoading(false);
}
}

loadSavedRestaurants();
return ()=>{active=false;};
},[session?.user?.id]);

useEffect(()=>{
localStorage.setItem('ff-liked',JSON.stringify(liked));
},[liked]);

const filtered=useMemo(()=>restaurants.filter(r=>{
const cuisineMatch=cuisine==='All'||r.cuisine===cuisine;
const priceMatch=r.price==null||r.price<=maxPrice;
const ratingMatch=r.rating==null||r.rating>=minRating;
const searchMatch=!query||[r.name,r.cuisine,r.area,...(r.tags||[])]
.join(' ').toLowerCase().includes(query.toLowerCase());
return cuisineMatch&&priceMatch&&ratingMatch&&searchMatch;
}),[restaurants,query,cuisine,maxPrice,minRating]);

useEffect(()=>setIndex(0),[query,cuisine,maxPrice,minRating,hasSearched]);

const current=filtered[index];
const savedRows=savedCache;

const searchNearby=async(lat,lon,searchRadius=radius)=>{
setLocationBusy(true);
setSearchError('');

try {
const results=await findNearbyRestaurants(lat,lon,searchRadius);
const converted=results.map((r,i)=>convertOsmRestaurant(r,i,lat,lon));

setLiveRestaurants(converted);
setHasSearched(true);
setUserCoords({latitude:lat,longitude:lon});
setLocation(`${lat.toFixed(3)}, ${lon.toFixed(3)}`);
setIndex(0);

notify(converted.length
?`Found ${converted.length} nearby restaurants!`
:'No restaurants found. Try a larger radius.');
} catch(error) {
console.error(error);

const message=error?.message||'Unable to load restaurants. Please try again.';
const friendlyMessage=message.includes('daily searches')
?"You've used all 5 free searches for today. Your searches reset at 7:00 AM Thailand time. Upgrade to FoodieFind+ for unlimited searches."
:message;

setSearchError(friendlyMessage);
notify(friendlyMessage);
} finally {
setLocationBusy(false);
}
};

const locate=()=>{
if(!navigator.geolocation) {
notify('Location is not supported by this browser.');
return;
}

setLocationBusy(true);

navigator.geolocation.getCurrentPosition(
position=>searchNearby(position.coords.latitude,position.coords.longitude,radius),
error=>{
console.error(error);
setLocation('Location permission not granted');
setLocationBusy(false);
notify('Please allow location access in your browser.');
},
{enableHighAccuracy:true,timeout:15000,maximumAge:60000}
);
};

const changeRadius=value=>{
const newRadius=Number(value);
setRadius(newRadius);
if(userCoords) searchNearby(userCoords.latitude,userCoords.longitude,newRadius);
};

// Save or remove a restaurant using the secure Supabase RPC.
const toggleSave=async restaurant=>{
if(!restaurant) return;

if(!session?.user) {
setAuthMode('signup');
setShowAuth(true);
return;
}


const restaurantId=String(restaurant.id);
const alreadySaved=saved.some(id=>String(id)===restaurantId);

try {
if(alreadySaved) {
const {error}=await supabase.rpc('unsave_restaurant',{
p_restaurant_id:restaurantId
});

if(error) throw error;

setSaved(previous=>previous.filter(id=>String(id)!==restaurantId));
setSavedCache(previous=>previous.filter(item=>String(item.id)!==restaurantId));
notify('Restaurant removed from saved.');
return;
}

const {data,error}=await supabase.rpc('save_restaurant',{
p_restaurant_id:restaurantId,
p_restaurant_data:restaurant
});

if(error) throw error;

const result=Array.isArray(data)?data[0]:data;

if(!result?.success) {
notify(result?.error||'Unable to save this restaurant.');
return;
}

setSaved(previous=>[...previous.filter(id=>String(id)!==restaurantId),restaurantId]);
setSavedCache(previous=>[
restaurant,
...previous.filter(item=>String(item.id)!==restaurantId)
]);

notify('Restaurant saved successfully!');
} catch(error) {
console.error('Save error:',error);
notify(error.message||'Unable to update saved restaurants.');
}
};

const swipe=async direction=>{
if(!current) return;

if (!session?.user) {
// Guests must create an account to Like.
if (direction > 0) {
setAuthMode('signup');
setShowAuth(true);
return;
}

// Check the guest's daily Skip allowance.
const { data, error } = await supabase.functions.invoke(
'guest-swipe-limit',
{ body: {} }
);

if (error || !data?.allowed) {
let message = data?.error ||
'Unable to verify your daily skip allowance. Please try again.';

if (error?.context) {
try {
const details = await error.context.json();
message = details.error || message;
} catch {}
}

notify(message);
return;
}

// Only advance after the server approves the Skip.
setIndex(i => i + 1);
return;
}


let usage;


try {
const {data,error}=await supabase.rpc('consume_daily_usage',{p_action:'swipe'});
if(error) throw error;
usage=Array.isArray(data)?data[0]:data;
} catch(error) {
console.error('Swipe limit check failed:',error);
notify('Unable to check your swipe limit. Please try again.');
return;
}

if(!usage?.allowed) {
notify("You've used all 20 free swipes for today. Upgrade to FoodieFind+ for unlimited swipes.");
return;
}

if(direction>0) {
setLiked(previous=>previous.includes(current.id)?previous:[...previous,current.id]);

if(!saved.some(id=>String(id)===String(current.id))) {
const {data,error}=await supabase.rpc('save_restaurant',{
p_restaurant_id:String(current.id),
p_restaurant_data:current
});

if(error) {
console.error('Automatic save failed:',error);
notify('Liked, but the restaurant could not be saved.');
} else {
const result=Array.isArray(data)?data[0]:data;

if(result?.success) {
setSaved(previous=>[...previous,String(current.id)]);
setSavedCache(previous=>[
current,
...previous.filter(item=>String(item.id)!==String(current.id))
]);
notify('Added to your favourites');
} else {
notify(result?.error||'Liked, but the save limit has been reached.');
}
}
} else {
notify('Added to your favourites');
}
} else {
notify('Skipped');
}

setIndex(i=>i+1);
};

const handlePointerDown=event=>{
if(event.pointerType==='mouse'&&event.button!==0) return;
pointerStart.current={x:event.clientX,y:event.clientY};
};

const handlePointerUp=event=>{
if(!pointerStart.current) return;

const dx=event.clientX-pointerStart.current.x;
const dy=event.clientY-pointerStart.current.y;
pointerStart.current=null;

if(Math.abs(dx)>75&&Math.abs(dx)>Math.abs(dy)*1.2) {
swipe(dx>0?1:-1);
}
};

const reset=()=>setIndex(0);

const handleLogout=async()=>{
if(loggingOut) return;
setLoggingOut(true);

try {
const {error}=await supabase.auth.signOut();
if(error) throw error;
setTab('Discover');
notify('Logged out successfully.');
} catch(error) {
console.error('Logout failed:',error);
notify(error.message||'Unable to log out. Please try again.');
} finally {
setLoggingOut(false);
}
};

// Start a Stripe Checkout session.
const handleCheckout=async plan=>{
if(checkoutBusy) return;

if(plan!=='monthly'&&plan!=='yearly') {
notify('Invalid subscription plan.');
return;
}

if(!session?.access_token) {
notify('Please log in again before subscribing.');
return;
}

setCheckoutBusy(true);

try {
const {data,error}=await supabase.functions.invoke(
'create-checkout-session',
{body:{plan}}
);

if(error) {
let message=error.message||'Unable to start checkout.';

try {
const response=error.context;
if(response&&typeof response.clone==='function') {
const body=await response.clone().json();
if(body?.error) message=body.error;
}
} catch {}

throw new Error(message);
}

if (!data?.url) {
throw new Error(data?.error || 'Stripe did not return a checkout URL.');
}

// TikTok: Track successful checkout initiation
try {
window.ttq?.track('InitiateCheckout', {
contents: [
{
content_id: `foodiefind_plus_${plan}`,
content_type: 'product',
content_name: `FoodieFind+ ${plan}`
}
]
});} catch (trackingError) {
console.warn('TikTok tracking failed:', trackingError);
}

// Redirect to Stripe Checkout
window.location.assign(data.url);
} catch(error) {
console.error('Checkout error:',error);
notify(error.message||'Unable to start checkout. Please try again.');
setCheckoutBusy(false);
}
};

// Open the Stripe Customer Portal.
const handleManageSubscription = async () => {
if (portalBusy) return;

setPortalBusy(true);

try {
const { data, error } = await supabase.functions.invoke(
'create-customer-portal',
{ body: {} }
);

if (error) {
let message = error.message || 'Unable to open billing portal.';

try {
const response = error.context;
if (response && typeof response.clone === 'function') {
const body = await response.clone().json();
if (body?.error) message = body.error;
}
} catch {}

throw new Error(message);
}

if (!data?.url) {
throw new Error(data?.error || 'Stripe did not return a portal URL.');
}

window.location.assign(data.url);
} catch (error) {
console.error('Billing portal error:', error);
notify(error.message || 'Unable to open subscription management.');
setPortalBusy(false);
}
};

const header=(title,sub)=>(
<header className="top">
<div>
<div className="brand">FOODIE<span>FIND</span></div>
<h1>{title}</h1>
<p>{sub}</p>
</div>
<button className="loc" onClick={locate}>
<MapPin size={15}/>
<span>{locationBusy?'Searching…':location==='Location not set'?'Find nearby':location}</span>
</button>
</header>
);

const card=restaurant=>(
<article className="restaurant-row" key={restaurant.id} onClick={()=>setSelected(restaurant)}>
<img src={restaurant.image} alt={restaurant.name}/>
<div className="row-info">
<b>{restaurant.name}</b>
<small>{restaurant.cuisine} · {restaurant.area}</small>
<div className="row-meta">
{restaurant.rating!=null&&<span>★ {restaurant.rating.toFixed(1)}</span>}
<span>{priceLabel(restaurant.price)}</span>
{restaurant.distance!=null&&<span>{restaurant.distance.toFixed(1)} km</span>}
</div>
{restaurant.isOSM&&<small>{restaurant.openingHoursText?'Hours listed in OpenStreetMap':'Opening hours unavailable'}</small>}
</div>
<button className="save-mini" onClick={e=>{
e.stopPropagation();
toggleSave(restaurant);
}}>
<Heart size={19} fill={saved.some(id=>String(id)===String(restaurant.id))?'currentColor':'none'}/>
</button>
</article>
);

const openHours=restaurant=>{
if(!restaurant.isOSM) return <p>Opening hours unavailable.</p>;

const hours=getHoursInfo(restaurant);

return (
<>
<p>Current status unavailable from OpenStreetMap.</p>
{hours.descriptions.length>0
?<ul>{hours.descriptions.map((day,i)=><li key={i}>{day}</li>)}</ul>
:<p>Opening hours are not listed in OpenStreetMap for this place.</p>}
</>
);
};

const legalHeader=(title,subtitle)=>(
<header className="top">
<div>
<div className="brand">FOODIE<span>FIND</span></div>
<h1>{title}</h1>
<p>{subtitle}</p>
</div>
<button className="loc" onClick={()=>setTab('Discover')}>
<ArrowLeft size={16}/><span>Back</span>
</button>
</header>
);

if(authLoading) {
return (
<div className="app-shell" style={{minHeight:'100vh',display:'grid',placeItems:'center'}}>
Loading FoodieFind...
</div>
);
}

if (passwordRecovery) {
return <AuthScreen key="recovery" recovery={true} />;
}

if (showAuth && !session) {
return (
<AuthScreen
key={authMode}
initialMode={authMode}
onClose={() => setShowAuth(false)}
/>
);
}


return (
<div className="app-shell">
<nav className="desktop-nav">
<a className="brand" onClick={()=>setTab('Discover')}>FOODIE<span>FIND</span></a>
<div className="nav-links">
{[
['Discover',Compass],['Explore',Map],['Saved',Bookmark],['FoodieFind+',Crown]
].map(([name,Icon])=>(
<button
className={tab===name?'active':''}
onClick={()=>{
if ((name==='Saved'||name==='FoodieFind+') && !session?.user) {
setAuthMode('signup');
setShowAuth(true);
return;
}
setTab(name);
}}
key={name}
>

<Icon size={17}/>{name}
</button>
))}
</div>
<button className="profile-nav" onClick={()=>setTab('Profile')}>
<UserRound size={17}/> Profile
</button>
</nav>

<main className="main">

{tab==='Discover'&&<>
{header('Discover','Find somewhere worth going.')}
{!session?.user && (
<div style={{
background: 'linear-gradient(135deg, #252525, #171717)',
border: '1px solid #444',
borderRadius: '14px',
padding: '18px',
margin: '16px 0',
color: '#fff'
}}>
<h3 style={{ margin: '0 0 8px', fontSize: '18px' }}>
Your next favourite meal starts here.
</h3>

<p style={{
margin: '0 0 14px',
color: '#bbb',
fontSize: '14px',
lineHeight: '1.5'
}}>
Create your free account to save restaurants you love
and build your personal food list.
</p>

<button
type="button"
className="primary"
onClick={() => {
setAuthMode('signup');
setShowAuth(true);
}}
>
Create Your Free Account →
</button>

<p style={{ margin: '12px 0 0', fontSize: '13px', color: '#aaa' }}>
Already have an account?{' '}
<button
type="button"
className="text-button"
onClick={() => {
setAuthMode('login');
setShowAuth(true);
}}
>
Log in
</button>
</p>
</div>
)}
    {session?.user && !isPlus && (
<div style={{
background: 'linear-gradient(135deg, #302414, #171717)',
border: '1px solid #80652f',
borderRadius: '14px',
padding: '18px',
margin: '16px 0',
color: '#fff'
}}>
<h3 style={{ margin: '0 0 8px', fontSize: '18px' }}>
<Crown size={18} style={{ display: 'inline', marginRight: '7px' }} />
Unlock FoodieFind+
</h3>

<p style={{
margin: '0 0 14px',
color: '#ccc',
fontSize: '14px',
lineHeight: '1.5'
}}>
Enjoy unlimited restaurant searches, swipes and saved favourites.
</p>

<button
type="button"
className="primary"
onClick={() => {
setTab('FoodieFind+');
}}
>
Explore FoodieFind+ →
</button>
</div>
)}
<div className="searchline">
<div className="searchbox">
<Search size={18}/>
<input placeholder="Search food, places, cuisine…" value={query} onChange={e=>setQuery(e.target.value)}/>
{query&&<button onClick={()=>setQuery('')}>×</button>}
</div>
<button className="filter-button" onClick={()=>setFilters(!filters)}>
<SlidersHorizontal size={19}/>
</button>
</div>

<div className="location-tools">
<div>
<label>Search radius</label>
<select value={radius} onChange={e=>changeRadius(e.target.value)}>
<option value="1000">1 km</option>
<option value="3000">3 km</option>
<option value="5000">5 km</option>
<option value="10000">10 km</option>
<option value="15000">15 km</option>
</select>
</div>
<button className="primary" onClick={locate} disabled={locationBusy}>
<Navigation size={15}/>{locationBusy?'Searching…':'Find nearby'}
</button>
</div>

<div className="chips">
{cuisines.map(c=>(
<button key={c} className={cuisine===c?'chip selected':'chip'} onClick={()=>setCuisine(c)}>{c}</button>
))}
</div>

{filters&&<div className="filter-panel">
<label>
Maximum price
{hasSearched&&<small>Unavailable for live OSM listings</small>}
<select disabled={hasSearched} value={maxPrice} onChange={e=>setMaxPrice(+e.target.value)}>
<option value="1">฿</option>
<option value="2">฿฿</option>
<option value="3">฿฿฿</option>
</select>
</label>
<label>
Minimum rating
{hasSearched&&<small>Ratings are not provided by OSM</small>}
<select disabled={hasSearched} value={minRating} onChange={e=>setMinRating(+e.target.value)}>
<option value="0">Any</option>
<option value="4">4.0+</option>
<option value="4.5">4.5+</option>
<option value="4.7">4.7+</option>
</select>
</label>
<button className="text-button" onClick={()=>{setMaxPrice(3);setMinRating(0);setCuisine('All');}}>Reset filters</button>
</div>}

{searchError&&<div className="note-box">
{searchError}
<button className="text-button" onClick={locate}>Try again</button>
</div>}

<div className="section-line">
<h2>Your next favourite</h2>
<span>{filtered.length?Math.min(index+1,filtered.length):0} / {filtered.length}</span>
</div>

<p className="data-label">{hasSearched?'LIVE RESULTS · OPENSTREETMAP':'DEMO RESTAURANTS · FIND NEARBY TO SEARCH LIVE'}</p>
{hasSearched&&<OSMAttribution/>}

{current?(
<div className="swipe-wrap">
<div className="swipe-card" style={{touchAction:'pan-y',cursor:'grab'}} onPointerDown={handlePointerDown} onPointerUp={handlePointerUp} onPointerCancel={()=>{pointerStart.current=null;}}>
<img src={current.image} alt={current.name}/>
<div className="shade"/>
<div className="pick">✦ {current.isOSM?'NEAR YOU':'PICK FOR YOU'}</div>
<button className="heart-top" onClick={()=>toggleSave(current)}>
<Heart fill={saved.some(id=>String(id)===String(current.id))?'currentColor':'none'}/>
</button>
<div className="card-content">
<div className="card-stats">
{current.rating!=null&&<span>★ {current.rating.toFixed(1)}</span>}
<span>{current.cuisine}</span>
<span>{priceLabel(current.price)}</span>
</div>
<h2>{current.name}</h2>
<p><MapPin size={14}/> {current.area}</p>
{current.distance!=null&&<p><Navigation size={14}/>{current.distance.toFixed(1)} km away</p>}
{current.reviewCount>0&&<p>{current.reviewCount.toLocaleString()} reviews</p>}
{current.isOSM&&<p>{current.openingHoursText?`Opening hours: ${current.openingHoursText}`:'Opening hours unavailable'}</p>}
<p className="description">{current.description}</p>
<div className="tags">{current.tags.map(tag=><span key={tag}>{tag}</span>)}</div>
<button className="details-link" onClick={()=>setSelected(current)}>
View restaurant details <ChevronRight size={16}/>
</button>
</div>
</div>
<div className="swipe-actions">
<button className="pass" onClick={()=>swipe(-1)} aria-label="Skip"><X/></button>
<button className="undo" onClick={reset} aria-label="Restart"><RotateCcw size={18}/></button>
<button className="like" onClick={()=>swipe(1)} aria-label="Like"><Heart fill="currentColor"/></button>
</div>
<p className="hint">SWIPE RIGHT TO LIKE · LEFT TO SKIP</p>
</div>
):(
<div className="empty">
<Sparkles size={34}/>
<h2>{filtered.length===0?'No matching restaurants':"You've seen them all"}</h2>
<p>Try another cuisine, change your filters or search radius.</p>
<button className="primary" onClick={reset}>Start again</button>
<button className="text-button" onClick={locate}><RefreshCw size={14}/> Search again</button>
</div>
)}
</>}

{tab==='Explore'&&<>
{header('Explore','Discover restaurants around you.')}
<div className="location-tools">
<div>
<label>Search radius</label>
<select value={radius} onChange={e=>changeRadius(e.target.value)}>
<option value="1000">1 km</option>
<option value="3000">3 km</option>
<option value="5000">5 km</option>
<option value="10000">10 km</option>
<option value="15000">15 km</option>
</select>
</div>
<button className="primary" onClick={locate} disabled={locationBusy}>
<Navigation size={15}/>{locationBusy?'Searching…':'Find nearby'}
</button>
</div>
<RestaurantMap restaurants={restaurants} userCoords={userCoords} onSelect={setSelected}/>
{hasSearched&&<OSMAttribution/>}
<h2 className="list-title">Nearby restaurants ({restaurants.length})</h2>
{restaurants.map(card)}
</>}

{tab==='Saved'&&<>
{header('Saved','Your shortlist of places to try.')}
<div className="list-wrap">
{savedLoading?(
<div className="empty"><p>Loading your saved restaurants...</p></div>
):savedRows.length? savedRows.map(card):(
<div className="empty">
<Bookmark size={34}/>
<h2>No saved restaurants yet</h2>
<p>Like a restaurant while discovering to add it here.</p>
<button className="primary" onClick={()=>setTab('Discover')}>Discover restaurants</button>
</div>
)}
</div>
</>}

{tab==='FoodieFind+'&&<>
{header('FoodieFind+','More discovery, fewer limits.')}
<section className="plus-card">
<div className="plus-kicker"><Crown size={17}/> FOODIEFIND PLUS</div>
<h2>Discover more.<br/>Save more.</h2>
<p>Enjoy more of the restaurant discovery experience.</p>

{isPlus ? (
<>
<div className="price-line"><strong>You're a Plus member!</strong></div>
<p>Your subscription is active or in its free trial.</p>
</>
) : (
<>
<div className="price-line"><strong>$3.99</strong><span>/ month</span></div>
<p className="annual">or $29.99 per year</p>

<div className="benefits">
{[
'Unlimited Find Nearby searches',
'Unlimited restaurant swipes',
'Unlimited saved restaurants'
].map(x=><div key={x}><span>✓</span>{x}</div>)}
</div>

<button
className="primary full"
onClick={()=>handleCheckout('monthly')}
disabled={checkoutBusy}
>
{checkoutBusy?'Connecting to Stripe…':'Start 7-day free trial · Monthly'}
</button>

<button
className="primary full"
style={{marginTop:'12px'}}
onClick={()=>handleCheckout('yearly')}
disabled={checkoutBusy}
>
{checkoutBusy?'Connecting to Stripe…':'Start 7-day free trial · Yearly'}
</button>

<small className="disclaimer">
7-day free trial. Subscription renews automatically at the selected
price unless cancelled. Payment details may be required at checkout.
</small>
</>
)}
</section>
</>}

{isPlus && (
<button
className="primary full"
style={{marginBottom:'12px'}}
onClick={handleManageSubscription}
disabled={portalBusy}
>
{portalBusy ? 'Opening…' : 'Manage Subscription'}
</button>
)}

{tab==='Profile'&&!session?.user&&<>
{header('Welcome to FoodieFind','Sign in to access your profile.')}
<div className="plus-card">
<h2>Your food journey starts here.</h2>
<p>Create an account to save restaurants and sync your favourites.</p>
<button
className="primary full"
onClick={()=>{
setAuthMode('signup');
setShowAuth(true);
}}
>
Create account
</button>
<button
className="text-button"
onClick={()=>{
setAuthMode('login');
setShowAuth(true);
}}
>
Already have an account? Log in
</button>
</div>
</>}

{tab==='Profile'&&session?.user&&<>
{header('Your profile','Your FoodieFind activity.')}
<div className="profile-card">

<div className="avatar"><UserRound/></div>
<h2>{session.user.email}</h2>
<p>Your FoodieFind account.</p>
<div className="stats">
<div><b>{liked.length}</b><small>LIKED</small></div>
<div><b>{saved.length}</b><small>SAVED</small></div>
<div><b>{restaurants.length}</b><small>{hasSearched?'NEARBY':'DEMO PLACES'}</small></div>
</div>
{isPlus && (
<button
className="primary full"
style={{ marginBottom: '12px' }}
onClick={handleManageSubscription}
disabled={portalBusy}
>
{portalBusy ? 'Opening…' : 'Manage Subscription'}
</button>
)}


<button className="primary full" onClick={handleLogout} disabled={loggingOut}>
<LogOut size={16}/>{loggingOut?'Logging out…':'Log out'}
</button>
<button
className="text-button"
style={{ color: '#dc2626', marginTop: '16px' }}
onClick={() => setDeleteConfirm(true)}
>
Delete Account
</button>

{deleteConfirm && (
<div className="note-box" style={{ marginTop: '12px' }}>
<h3>Delete your account?</h3>
<p>
This action is permanent. Your account and associated
personal data will be deleted where legally permitted.
Any active subscription must be cancelled separately.
</p>

<button
className="primary full"
style={{ background: '#dc2626' }}
onClick={handleDeleteAccount}
disabled={deleteBusy}
>
{deleteBusy ? 'Deleting…' : 'Confirm Delete Account'}
</button>

<button
className="text-button"
onClick={() => setDeleteConfirm(false)}
disabled={deleteBusy}
>
Cancel
</button>
</div>
)}
</div>
<div className="note-box">
Your saved restaurants are synced with your FoodieFind account. Your likes remain stored on this device.
</div>
</>}

{tab==='Licences'&&<>
{legalHeader('Open Data & Licences','Transparency about our data sources.')}
<div style={{maxWidth:'760px',margin:'0 auto',display:'grid',gap:'16px'}}>
<LegalSection title="OpenStreetMap Data">
<p>FoodieFind uses OpenStreetMap (OSM) data to help users discover nearby restaurants and places.</p>
<p>© OpenStreetMap contributors.</p>
<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">View OpenStreetMap copyright information ↗</a>
</LegalSection>
<LegalSection title="Open Database Licence (ODbL)">
<p>OpenStreetMap data is made available under the Open Database Licence (ODbL). Commercial use is permitted, subject to the licence conditions.</p>
<p>These conditions may include attribution and share-alike obligations when distributing certain databases derived from OSM data.</p>
<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Read the ODbL licence ↗</a>
</LegalSection>
<LegalSection title="Map Services">
<p>Map tiles are provided by OpenStreetMap's public tile service. Use of this service is subject to its usage policy.</p>
<a href="https://operations.osmfoundation.org/policies/tiles/" target="_blank" rel="noreferrer">Read the tile usage policy ↗</a>
<p>Map issues can be reported to OpenStreetMap.</p>
<a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Report a map issue ↗</a>
</LegalSection>
<LegalSection title="Restaurant Information">
<p>Restaurant names, locations and other available details may be incomplete, inaccurate or outdated. Opening hours and other information should be verified with the restaurant before visiting.</p>
</LegalSection>
<LegalSection title="Third-Party Services and Images">
<p>FoodieFind uses third-party services to retrieve geographic information and display maps. Restaurant images may be illustrative rather than actual photographs of the listed restaurant.</p>
</LegalSection>
<LegalSection title="FoodieFind Ownership">
<p>FoodieFind's original branding, software and interface are separate from OpenStreetMap data and are subject to their respective ownership and licensing terms.</p>
</LegalSection>
<LegalSection title="Contact">
<p>For questions about data sources or licensing, please contact FoodieFind Support.</p>
<p>Contact email: trainingnoo@gmail.com</p>
</LegalSection>
<p style={{fontSize:'12px',opacity:0.65,lineHeight:1.6}}>
Last updated: 16 December 2026. This page provides general licensing information and does not replace applicable licence notices or database-sharing obligations.
</p>
<button className="primary full" onClick={()=>setTab('Discover')}>Back to Discover</button>
</div>
</>}

{tab==='Privacy'&&<>
{legalHeader('Privacy Policy','How FoodieFind handles information.')}
<div style={{maxWidth:'760px',margin:'0 auto',display:'grid',gap:'16px'}}>
<LegalSection title="1. About FoodieFind">
<p>FoodieFind is an independently operated restaurant discovery project. This policy explains how information is handled when you use the website.</p>
<p>Privacy contact: trainingnoo@gmail.com</p>
</LegalSection>
<LegalSection title="2. Information We Handle">
<p><b>Account information:</b> When you register, Supabase Authentication processes your email address and password credentials to provide account access and verification.</p>
<p><b>Location:</b> If you grant browser location permission, FoodieFind obtains your device coordinates to search for nearby restaurants.</p>
<p><b>Search requests:</b> Your search coordinates and selected radius are sent to our Supabase backend to retrieve nearby restaurant information.</p>
<p><b>Saved restaurants:</b> These are stored in your FoodieFind account through Supabase. Likes remain stored in your browser's local storage.</p>
<p><b>Technical information:</b> Our backend and service providers may process IP addresses, request details, timestamps, browser information and diagnostic information.</p>
</LegalSection>
<LegalSection title="3. How We Use Information">
<ul>
<li>To create and manage user accounts.</li>
<li>To authenticate users and support password recovery.</li>
<li>To search for restaurants near your chosen location.</li>
<li>To display restaurant locations on the map.</li>
<li>To store and sync saved restaurants across devices.</li>
<li>To remember likes on your device.</li>
<li>To cache restaurant search results and reduce repeated requests.</li>
<li>To manage request limits, maintain service security and troubleshoot errors.</li>
</ul>
</LegalSection>
<LegalSection title="4. Location Permission">
<p>Location access is requested through your browser. You can refuse permission or disable it through your browser or device settings.</p>
<p>When you request a nearby search, coordinates are sent to FoodieFind's backend and used to query the Overpass service. Avoid using the service if you do not want your search location processed by these services.</p>
<p>Without location permission, nearby searches may not work as intended. You can still explore the demo listings.</p>
</LegalSection>
<LegalSection title="5. Third-Party Services">
<p><b>Supabase:</b> Provides authentication, backend infrastructure, database storage, restaurant caching and request management.</p>
<p><b>OpenStreetMap:</b> Supplies geographic and map data under its applicable licence.</p>
<p><b>Overpass provider (ovp.dresel.systems):</b> Retrieves OpenStreetMap data for nearby searches.</p>
<p><b>Pexels:</b> Provides illustrative images used in the interface.</p>
<p>These providers operate under their own terms and privacy policies. Their processing may take place outside Thailand.</p>
</LegalSection>
<LegalSection title="6. Data Storage and Retention">
<p>Account information is processed by Supabase Authentication according to its service terms and applicable settings.</p>
<p>Saved restaurants are stored in your Supabase account. Likes remain in browser local storage until you remove them or clear your browser data.</p>
<p>FoodieFind's restaurant cache is configured with a six-hour expiry period. This is a cache expiry setting, not a statement that all server backups, logs or other records are deleted after six hours.</p>
<p>Our backend rate-limiting records and service logs may have separate retention periods.</p>
<p>Third-party providers apply their own retention policies.</p>
</LegalSection>
<LegalSection title="7. Your Privacy Choices and Rights">
<p>You can deny or revoke browser location permission through your device settings. You can remove saved restaurants through the Saved section. Likes can be cleared by clearing the website's local storage.</p>
<p>For account-related requests, including account deletion, contact FoodieFind Support at trainingnoo@gmail.com.</p>
<p>Depending on applicable law, you may have rights to request access to, correction of, deletion of, restriction of or objection to certain personal data, and to lodge a complaint with the relevant authority.</p>
</LegalSection>
<LegalSection title="8. Children's Privacy">
<p>FoodieFind will review applicable age-related privacy requirements and appropriate safeguards before public launch.</p>
</LegalSection>
<LegalSection title="9. International Processing">
<p>FoodieFind uses third-party infrastructure and services. Information may be processed in countries outside Thailand. Applicable safeguards and transfer requirements will be reviewed before public launch.</p>
</LegalSection>
<LegalSection title="10. Policy Changes">
<p>This policy may be updated as FoodieFind develops new features or changes its data practices. The latest version will be published on this page.</p>
</LegalSection>
<LegalSection title="11. Contact">
<p>FoodieFind is currently independently operated.</p>
<p>Privacy contact: trainingnoo@gmail.com</p>
</LegalSection>
<p style={{fontSize:'12px',opacity:0.65,lineHeight:1.6}}>
Last updated: 17 December 2026. This is a draft privacy disclosure based on the current known FoodieFind implementation. It must be checked against actual hosting, authentication, logging, retention, international transfer and privacy-request arrangements before launch.
</p>
<button className="primary full" onClick={()=>setTab('Discover')}>Back to Discover</button>
</div>
</>}

{tab==='Terms'&&<>
{legalHeader('Terms of Service','Rules for using FoodieFind.')}
<div style={{maxWidth:'760px',margin:'0 auto',display:'grid',gap:'16px'}}>

<LegalSection title="1. About FoodieFind">
<p>FoodieFind is an independently operated restaurant discovery project. It is not currently presented as a registered company.</p>
<p>By accessing or using FoodieFind, you agree to these Terms.</p>
<p>Contact: trainingnoo@gmail.com</p>
</LegalSection>

<LegalSection title="2. Eligibility and Accounts">
<p>You must be legally capable of agreeing to these Terms under the laws applicable to you. Where required, users who are not legally capable must use the service with appropriate parental or guardian involvement.</p>
<p>You are responsible for maintaining the security of your account credentials and for activity conducted through your account.</p>
</LegalSection>

<LegalSection title="3. The Service">
<p>FoodieFind provides restaurant discovery, nearby search, maps, restaurant information, saved lists and optional paid features.</p>
<p>Features may change, be limited, suspended or discontinued as the project develops.</p>
<p>FoodieFind does not own, operate, inspect or endorse the restaurants listed.</p>
</LegalSection>

<LegalSection title="4. Restaurant Information">
<p>Restaurant names, addresses, categories, locations, ratings, opening hours, images and other information may be incomplete, inaccurate or outdated.</p>
<p>You should independently verify important information directly with the restaurant before visiting.</p>
<p>FoodieFind does not guarantee restaurant quality, availability, safety, prices or opening hours.</p>
</LegalSection>

<LegalSection title="5. Acceptable Use">
<p>You agree not to misuse the service, interfere with its operation, attempt unauthorised access, overload its infrastructure, scrape information in violation of applicable terms, or use the service for unlawful purposes.</p>
</LegalSection>

<LegalSection title="6. Subscriptions">
<p>Some features require FoodieFind+. Subscription prices, trial details, renewal and cancellation information are described on the Subscription & Billing page and at checkout.</p>
</LegalSection>

<LegalSection title="7. Third-Party Services">
<p>FoodieFind uses third-party services that may include Supabase, Stripe, Cloudflare, OpenStreetMap, Overpass and Pexels.</p>
<p>Your use of third-party services may also be subject to their own terms and privacy policies.</p>
</LegalSection>

<LegalSection title="8. Intellectual Property and Open Data">
<p>FoodieFind's original software, branding and interface are separate from third-party data and materials.</p>
<p>OpenStreetMap data is provided under the ODbL. Other third-party materials remain subject to their respective licences.</p>
</LegalSection>

<LegalSection title="9. Availability">
<p>The service is provided on an as-available basis. We do not guarantee uninterrupted availability, error-free operation or that every feature will always be available.</p>
</LegalSection>

<LegalSection title="10. Limitation of Liability">
<p>To the extent permitted by applicable law, FoodieFind is not liable for indirect or consequential losses arising from use of the service, reliance on restaurant information, third-party service interruptions or inability to access the service.</p>
<p>Nothing in these Terms excludes liability that cannot lawfully be excluded.</p>
</LegalSection>

<LegalSection title="11. Suspension and Termination">
<p>We may restrict or suspend access where reasonably necessary to protect the service, users or third parties, address misuse, or comply with applicable law.</p>
<p>You may stop using FoodieFind at any time.</p>
</LegalSection>

<LegalSection title="12. Changes to These Terms">
<p>We may update these Terms as the service develops. The latest version will be published on this page.</p>
</LegalSection>

<LegalSection title="13. Governing Law and Contact">
<p>These Terms are intended to be governed by the laws of Thailand, subject to mandatory consumer protections that may apply.</p>
<p>Contact: trainingnoo@gmail.com</p>
</LegalSection>

<p style={{fontSize:'12px',opacity:0.65}}>
Last updated: 23 December 2026. These Terms are a general draft and should be reviewed for compliance with applicable law.
</p>

<button className="primary full" onClick={()=>setTab('Discover')}>Back to Discover</button>
</div>
</>}

{tab==='Subscription'&&<>
{legalHeader('Subscription & Billing','FoodieFind+ pricing, trial and cancellation.')}
<div style={{maxWidth:'760px',margin:'0 auto',display:'grid',gap:'16px'}}>

<LegalSection title="1. Subscription Plans">
<p><b>Monthly:</b> USD $3.99 per month.</p>
<p><b>Annual:</b> USD $29.99 per year.</p>
<p>The final price and applicable taxes or charges will be shown at checkout.</p>
</LegalSection>

<LegalSection title="2. Seven-Day Free Trial">
<p>Eligible subscriptions may include a seven-day free trial.</p>
<p>Unless cancelled before the trial ends, the subscription may automatically convert into a paid subscription at the price and billing interval displayed at checkout.</p>
<p>Trial eligibility and payment requirements are determined by the checkout configuration.</p>
</LegalSection>

<LegalSection title="3. Automatic Renewal">
<p>Subscriptions automatically renew at the end of each billing period unless cancelled before the next renewal.</p>
<p>By subscribing, you authorise recurring billing through Stripe at the displayed price.</p>
</LegalSection>

<LegalSection title="4. Cancellation">
<p>You can manage or cancel your subscription using the Manage Subscription button in your FoodieFind profile or FoodieFind+ page.</p>
<p>Cancellation prevents future renewals. Access to paid features may continue until the end of the current billing period, subject to the subscription configuration.</p>
<p>If you cannot access the billing portal, contact trainingnoo@gmail.com.</p>
</LegalSection>

<LegalSection title="5. Payments">
<p>Payments are processed by Stripe. FoodieFind does not intend to store full payment-card details.</p>
<p>Stripe processes payment information under its own terms and privacy policy.</p>
<p>Failed payments may result in payment retries, suspension or loss of paid access according to the applicable billing configuration.</p>
</LegalSection>

<LegalSection title="6. Refunds">
<p>Except where required by applicable law or expressly stated at checkout, payments are generally non-refundable for a billing period that has already started.</p>
<p>This does not affect mandatory consumer rights or remedies that apply under applicable law.</p>
<p>For billing questions or refund requests, contact trainingnoo@gmail.com. Do not send full payment-card details.</p>
</LegalSection>

<LegalSection title="7. Pricing and Feature Changes">
<p>We may change subscription prices or included features. Changes affecting existing subscriptions will be communicated where required by applicable law and payment-provider rules.</p>
</LegalSection>

<LegalSection title="8. Contact">
<p>Billing support: trainingnoo@gmail.com</p>
</LegalSection>

<p style={{fontSize:'12px',opacity:0.65}}>
Last updated: 23 December 2026. Check the actual Stripe trial, renewal and cancellation configuration before launch.
</p>

<button className="primary full" onClick={()=>setTab('Discover')}>Back to Discover</button>
</div>
</>}
</main>

<nav className="mobile-nav">
{[
['Discover',Compass],['Explore',Map],['Saved',Bookmark],
['FoodieFind+',Crown],['Profile',UserRound]
].map(([name,Icon])=>(
<button
className={tab===name?'active':''}
key={name}
onClick={()=>{
if ((name==='Saved'||name==='FoodieFind+') && !session?.user) {
setAuthMode('signup');
setShowAuth(true);
return;
}
setTab(name);
}}
>
<Icon size={19}/>
<span>{name==='FoodieFind+'?'Plus':name}</span>
</button>
))}
</nav>

{selected&&(
<div className="overlay" onClick={()=>setSelected(null)}>
<div className="detail-modal" onClick={e=>e.stopPropagation()}>
<button className="modal-close" onClick={()=>setSelected(null)}>×</button>
<img src={selected.image} alt={selected.name}/>
<div className="detail-body">
<div className="card-stats">
{selected.rating!=null&&<span>★ {selected.rating.toFixed(1)}</span>}
<span>{selected.cuisine}</span>
<span>{priceLabel(selected.price)}</span>
</div>
<h2>{selected.name}</h2>
<p><MapPin size={15}/> {selected.area}</p>
{selected.distance!=null&&<p><Navigation size={15}/>{selected.distance.toFixed(1)} km away</p>}
{selected.reviewCount>0&&<p>★ {selected.reviewCount.toLocaleString()} reviews</p>}
<section className="opening-hours">
<h3><Clock size={17}/> Opening hours</h3>
{openHours(selected)}
</section>
<p>{selected.description}</p>
<div className="tags">{(selected.tags||[]).map(tag=><span key={tag}>{tag}</span>)}</div>
<div className="sample-warning">
{selected.isOSM
?'Information supplied by OpenStreetMap. Details and opening hours may be incomplete; confirm before visiting.'
:'Sample listing — details are not verified.'}
</div>
{selected.mapsUrl&&(
<a className="primary full" href={selected.mapsUrl} target="_blank" rel="noreferrer">
Open in OpenStreetMap <ArrowUpRight size={16}/>
</a>
)}
<button className="primary full" onClick={()=>toggleSave(selected)}>
{saved.some(id=>String(id)===String(selected.id))?'Remove from saved':'Save restaurant'}
</button>
</div>
</div>
</div>
)}

{toast&&<div className="toast">{toast}</div>}

<footer>
© {new Date().getFullYear()} FoodieFind · Discover your next favourite.
<span>{hasSearched?'OpenStreetMap results':'Demo restaurant data'}</span>
<div style={{display:'flex',gap:'12px',justifyContent:'center',flexWrap:'wrap'}}>
<button className="text-button" onClick={()=>setTab('Licences')}>
<FileText size={14}/> Open Data & Licences
</button>

<button className="text-button" onClick={()=>setTab('Privacy')}>
<ShieldCheck size={14}/> Privacy Policy
</button>

<button className="text-button" onClick={()=>setTab('Terms')}>
<FileText size={14}/> Terms of Service
</button>

<button className="text-button" onClick={()=>setTab('Subscription')}>
<Crown size={14}/> Subscription & Billing
</button>

<button className="text-button" onClick={()=>setTab('Licences')}>
<FileText size={14}/> Open Data & Licences
</button>
<button className="text-button" onClick={()=>setTab('Privacy')}>
<ShieldCheck size={14}/> Privacy Policy
</button>
</div>
</footer>
</div>
);
}

createRoot(document.getElementById('root')).render(<App/>);

if('serviceWorker' in navigator&&import.meta.env.PROD) {
window.addEventListener('load',()=>{
navigator.serviceWorker.register('/sw.js').catch(()=>{});
});
}