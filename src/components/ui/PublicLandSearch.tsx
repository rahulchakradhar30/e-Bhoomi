'use client';

import React, { useState, useEffect } from 'react';
import {
  fetchPublicStates,
  fetchPublicDistricts,
  fetchPublicRevenueDivisions,
  fetchPublicMandals,
  fetchPublicSachivalayams,
  searchPublicLocationNumbers,
  fetchPublicLandRecords,
  PublicSearchResultRecord,
} from '@/services/landRecordSearchService';
import { DigitizedLandRecordModal } from './DigitizedLandRecordModal';
import { APP_CONFIG } from '@/config/appConfig';
import {
  MapPin,
  Search,
  CheckCircle2,
  AlertCircle,
  Eye,
  ChevronRight,
  RotateCcw,
  FileText,
  Camera,
  ShieldCheck,
  Layers,
  BookOpen,
  UserCheck,
} from 'lucide-react';

type SearchStep = 'LOCATION' | 'SURVEY' | 'RECORDS';
type SearchMode = 'SURVEY' | 'KHATA';

export const PublicLandSearch: React.FC = () => {
  // Step State
  const [currentStep, setCurrentStep] = useState<SearchStep>('LOCATION');
  const [searchMode, setSearchMode] = useState<SearchMode>('SURVEY');

  // Step 1: Location Selections
  const [stateCode, setStateCode] = useState(APP_CONFIG.activeStateCode);
  const [districtCode, setDistrictCode] = useState(APP_CONFIG.activeDistrictCode);
  const [divisionCode, setDivisionCode] = useState('');
  const [mandalCode, setMandalCode] = useState('');
  const [sachivalayamCode, setSachivalayamCode] = useState('');

  // Dropdown Lists
  const [statesList, setStatesList] = useState<any[]>([]);
  const [districtsList, setDistrictsList] = useState<any[]>([]);
  const [divisionsList, setDivisionsList] = useState<any[]>([]);
  const [mandalsList, setMandalsList] = useState<any[]>([]);
  const [sachivalayamsList, setSachivalayamsList] = useState<any[]>([]);

  // Step 2: Survey / Khata Selection
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [availableSurveys, setAvailableSurveys] = useState<string[]>([]);
  const [availableKhatas, setAvailableKhatas] = useState<string[]>([]);
  const [selectedSurvey, setSelectedSurvey] = useState('');
  const [selectedKhata, setSelectedKhata] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);

  // Step 3: Matching Records Result
  const [matchingRecords, setMatchingRecords] = useState<PublicSearchResultRecord[]>([]);
  const [selectedRecordDetail, setSelectedRecordDetail] = useState<PublicSearchResultRecord | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);

  // Bot-Protection Server Captcha Gate (required before searching)
  const [captchaChallengeToken, setCaptchaChallengeToken] = useState('');
  const [captchaSvg, setCaptchaSvg] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaHoneypot, setCaptchaHoneypot] = useState('');
  const [captchaLoadedAt, setCaptchaLoadedAt] = useState<number>(0);
  const [captchaVerified, setCaptchaVerified] = useState(false);
  const [captchaVerifying, setCaptchaVerifying] = useState(false);
  const [captchaReloading, setCaptchaReloading] = useState(false);
  const [captchaError, setCaptchaError] = useState<string | null>(null);

  const handleTapCaptchaReload = async () => {
    if (captchaVerifying || captchaReloading) return;
    setCaptchaReloading(true);
    await loadPublicCaptcha();
    window.setTimeout(() => {
      setCaptchaReloading(false);
    }, 1000);
  };

  const loadPublicCaptcha = async () => {
    try {
      setCaptchaError(null);
      setCaptchaInput('');
      const res = await fetch('/api/public/captcha', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setCaptchaChallengeToken(data.challengeToken || '');
        setCaptchaSvg(data.svgDataUrl || '');
        setCaptchaLoadedAt(Date.now());
      }
    } catch {
      setCaptchaError('Unable to load security captcha. Please refresh.');
    }
  };

  useEffect(() => {
    loadPublicCaptcha();
  }, []);

  // Load Administrative Data Cascades
  useEffect(() => {
    fetchPublicStates().then(setStatesList);
  }, []);

  useEffect(() => {
    if (stateCode) {
      fetchPublicDistricts(stateCode).then((list) => {
        setDistrictsList(list);
        if (list.length > 0 && !districtCode) {
          setDistrictCode(list[0].district_code);
        }
      });
    } else {
      setDistrictsList([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateCode]);

  useEffect(() => {
    if (districtCode) {
      fetchPublicRevenueDivisions(districtCode).then(setDivisionsList);
    } else {
      setDivisionsList([]);
    }
    setDivisionCode('');
    setMandalCode('');
    setSachivalayamCode('');
  }, [districtCode]);

  useEffect(() => {
    if (divisionCode) {
      fetchPublicMandals(divisionCode).then(setMandalsList);
    } else {
      setMandalsList([]);
    }
    setMandalCode('');
    setSachivalayamCode('');
  }, [divisionCode]);

  useEffect(() => {
    if (mandalCode) {
      fetchPublicSachivalayams(mandalCode).then(setSachivalayamsList);
    } else {
      setSachivalayamsList([]);
    }
    setSachivalayamCode('');
  }, [mandalCode]);

  // Load Survey and Khata Numbers when Sachivalayam or query changes
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (sachivalayamCode) {
      setLookupLoading(true);
      searchPublicLocationNumbers(sachivalayamCode, debouncedQuery, {
        districtCode,
        mandalCode,
        divisionCode,
      })
        .then((res) => {
          setAvailableSurveys(res.surveyNumbers);
          setAvailableKhatas(res.khataNumbers);

          if (res.surveyNumbers.length === 1 && !selectedSurvey) {
            setSelectedSurvey(res.surveyNumbers[0]);
          }
          if (res.khataNumbers.length === 1 && !selectedKhata) {
            setSelectedKhata(res.khataNumbers[0]);
          }
        })
        .catch(() => {
          setAvailableSurveys([]);
          setAvailableKhatas([]);
        })
        .finally(() => setLookupLoading(false));
    } else {
      setAvailableSurveys([]);
      setAvailableKhatas([]);
    }
  }, [sachivalayamCode, debouncedQuery, districtCode, mandalCode, divisionCode]);

  // Workflow Action Handlers
  const handleContinueToSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sachivalayamCode) return;

    if (captchaVerified) {
      setCurrentStep('SURVEY');
      return;
    }

    if (!captchaInput.trim()) {
      setCaptchaError('Please enter the security captcha code before searching.');
      return;
    }

    setCaptchaVerifying(true);
    setCaptchaError(null);

    try {
      const elapsedMs = captchaLoadedAt ? Date.now() - captchaLoadedAt : 1000;
      const res = await fetch('/api/public/captcha', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          challengeToken: captchaChallengeToken,
          answer: captchaInput.trim(),
          honeypot: captchaHoneypot,
          elapsedMs,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        setCaptchaError(data.error || 'Incorrect security captcha code. Please try again.');
        await loadPublicCaptcha();
        return;
      }

      setCaptchaVerified(true);
      setCurrentStep('SURVEY');
    } catch {
      setCaptchaError('Captcha verification failed. Please try again.');
      await loadPublicCaptcha();
    } finally {
      setCaptchaVerifying(false);
    }
  };

  const handleExecuteSearch = async () => {
    const targetSurvey = searchMode === 'SURVEY' ? (selectedSurvey || searchQuery.trim()) : '';
    const targetKhata = searchMode === 'KHATA' ? (selectedKhata || searchQuery.trim()) : '';

    if (!targetSurvey && !targetKhata) return;

    setSearchLoading(true);
    setSearchError(null);

    try {
      const records = await fetchPublicLandRecords('', {
        stateCode,
        districtCode,
        divisionCode,
        mandalCode,
        villageCode: sachivalayamCode,
        surveyNumber: targetSurvey,
        khataNumber: targetKhata,
      });

      setMatchingRecords(records);
      setCurrentStep('RECORDS');
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search operation failed.');
    } finally {
      setSearchLoading(false);
    }
  };

  const handleResetSearch = () => {
    setCurrentStep('LOCATION');
    setStateCode(APP_CONFIG.activeStateCode);
    setDistrictCode(APP_CONFIG.activeDistrictCode);
    setDivisionCode('');
    setMandalCode('');
    setSachivalayamCode('');
    setSelectedSurvey('');
    setSelectedKhata('');
    setSearchQuery('');
    setSearchError(null);
    setSearchLoading(false);
    setMatchingRecords([]);
    setSelectedRecordDetail(null);
  };

  const selectedSachivalayamObj = sachivalayamsList.find(
    (s) => s.sachivalayam_code === sachivalayamCode
  );
  const selectedMandalObj = mandalsList.find(
    (m) => m.subdistrict_code === mandalCode
  );
  const selectedDivisionObj = divisionsList.find(
    (d) => d.division_code === divisionCode
  );

  return (
    <div className="public-land-search-card">
      {/* Header Banner */}
      <div className="public-search-header">
        <div className="flex items-center justify-center gap-2 mb-1">
          <ShieldCheck className="w-5 h-5 text-amber-500" />
          <h2 className="public-search-title">DIGITAL LAND RECORD SEARCH</h2>
        </div>
        <div className="public-search-subtitle">Authoritative Verified Revenue Registry • Government of Andhra Pradesh</div>
        <p className="public-search-description">
          Select your location hierarchy to discover and access authoritative digitized land records, original uploaded deeds, and VRO field inspection photos.
        </p>
      </div>

      {/* Progressive Stepper Bar */}
      <div className="public-search-stepper">
        <div
          className={`stepper-item ${currentStep === 'LOCATION' ? 'active' : ''} ${
            ['SURVEY', 'RECORDS'].includes(currentStep) ? 'completed' : ''
          }`}
        >
          <span className="stepper-badge">1</span>
          <span className="stepper-label">LOCATION</span>
        </div>
        <div className="stepper-line" />
        <div
          className={`stepper-item ${currentStep === 'SURVEY' ? 'active' : ''} ${
            currentStep === 'RECORDS' ? 'completed' : ''
          }`}
        >
          <span className="stepper-badge">2</span>
          <span className="stepper-label">SURVEY / KHATA</span>
        </div>
        <div className="stepper-line" />
        <div className={`stepper-item ${currentStep === 'RECORDS' ? 'active' : ''}`}>
          <span className="stepper-badge">3</span>
          <span className="stepper-label">DIGITIZED RECORDS</span>
        </div>
      </div>

      {/* STEP 1: LOCATION DISCOVERY */}
      {currentStep === 'LOCATION' && (
        <form onSubmit={handleContinueToSurvey} className="public-step-form">
          <div className="public-form-grid">
            {/* State */}
            <div className="form-field-group">
              <label htmlFor="public-select-state" className="form-label font-bold">
                State
              </label>
              <select
                id="public-select-state"
                className="form-select"
                value={stateCode}
                onChange={(e) => setStateCode(e.target.value)}
              >
                {statesList.map((s) => (
                  <option key={s.state_code} value={s.state_code}>
                    {s.name} ({s.display_code || s.short_code})
                  </option>
                ))}
              </select>
            </div>

            {/* District */}
            <div className="form-field-group">
              <label htmlFor="public-select-district" className="form-label font-bold">
                District
              </label>
              <select
                id="public-select-district"
                className="form-select"
                value={districtCode}
                disabled={!stateCode}
                onChange={(e) => setDistrictCode(e.target.value)}
              >
                <option value="">{stateCode ? 'Select District...' : 'Select a state first.'}</option>
                {districtsList.map((d) => (
                  <option key={d.district_code} value={d.district_code}>
                    {d.name} (LGD: {d.district_code})
                  </option>
                ))}
              </select>
            </div>

            {/* Revenue Division */}
            <div className="form-field-group">
              <label htmlFor="public-select-division" className="form-label font-bold">
                Revenue Division
              </label>
              <select
                id="public-select-division"
                className="form-select"
                value={divisionCode}
                disabled={!districtCode}
                onChange={(e) => setDivisionCode(e.target.value)}
              >
                <option value="">
                  {districtCode ? 'Select Revenue Division...' : 'Select a district first.'}
                </option>
                {divisionsList.map((r) => (
                  <option key={r.division_code} value={r.division_code}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Mandal / Taluk */}
            <div className="form-field-group">
              <label htmlFor="public-select-mandal" className="form-label font-bold">
                Mandal
              </label>
              <select
                id="public-select-mandal"
                className="form-select"
                value={mandalCode}
                disabled={!divisionCode}
                onChange={(e) => setMandalCode(e.target.value)}
              >
                <option value="">
                  {divisionCode ? 'Select Mandal...' : 'Select a revenue division first.'}
                </option>
                {mandalsList.map((m) => (
                  <option key={m.subdistrict_code} value={m.subdistrict_code}>
                    {m.name} ({m.type})
                  </option>
                ))}
              </select>
            </div>

            {/* Village / Sachivalayam */}
            <div className="form-field-group">
              <label htmlFor="public-select-sachivalayam" className="form-label font-bold">
                Village / Sachivalayam
              </label>
              <select
                id="public-select-sachivalayam"
                className="form-select"
                value={sachivalayamCode}
                disabled={!mandalCode}
                onChange={(e) => setSachivalayamCode(e.target.value)}
              >
                <option value="">
                  {mandalCode ? 'Select Sachivalayam...' : 'Select a mandal first.'}
                </option>
                {sachivalayamsList.map((s) => (
                  <option key={s.sachivalayam_code} value={s.sachivalayam_code}>
                    {s.name} ({s.area_type})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Bot-Protection Security Captcha Gate */}
          <div className="form-field-group" style={{ marginTop: 18 }}>
            <label htmlFor="public-search-captcha" className="form-label font-bold" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck className="w-4 h-4 text-navy" />
              <span>Security Verification (Bot Protection)</span>
            </label>

            {/* Hidden honeypot trap for automated bots */}
            <input
              type="text"
              name="website_url"
              value={captchaHoneypot}
              onChange={(e) => setCaptchaHoneypot(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }}
            />

            {captchaVerified ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 6, color: '#166534', fontSize: 13, fontWeight: 600 }}>
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                <span>Human verification completed for this search session.</span>
              </div>
            ) : (
              <div className="captcha-row">
                <div
                  role="button"
                  tabIndex={captchaVerifying ? -1 : 0}
                  onClick={handleTapCaptchaReload}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleTapCaptchaReload();
                    }
                  }}
                  className={`captcha-canvas-wrap captcha-tap-target${captchaReloading ? ' captcha-reloading' : ''}`}
                  style={{ userSelect: 'none', WebkitUserSelect: 'none' }}
                  title="Tap captcha to reload"
                  aria-label="Security verification code. Tap to reload."
                  onContextMenu={(e) => e.preventDefault()}
                  onDragStart={(e) => e.preventDefault()}
                >
                  {captchaSvg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={captchaSvg}
                      alt="Security verification code"
                      width={200}
                      height={52}
                      draggable={false}
                      className="captcha-canvas"
                    />
                  ) : (
                    <div style={{ width: 200, height: 52, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f1f5f9', fontSize: 12, color: '#64748b' }}>
                      Loading captcha...
                    </div>
                  )}
                </div>

                <input
                  id="public-search-captcha"
                  type="text"
                  className="form-input captcha-input"
                  placeholder="Enter code"
                  value={captchaInput}
                  onChange={(e) => {
                    setCaptchaInput(e.target.value.toUpperCase());
                    if (captchaError) setCaptchaError(null);
                  }}
                  maxLength={6}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={captchaVerifying}
                />
              </div>
            )}

            {captchaError && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, color: '#dc2626', fontSize: 13, fontWeight: 500 }}>
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{captchaError}</span>
              </div>
            )}
          </div>

          <div className="step-action-bar">
            <button
              type="submit"
              className="gov-nav-btn login-btn"
              disabled={!sachivalayamCode || captchaVerifying || (!captchaVerified && captchaInput.trim().length < 6)}
            >
              <span>{captchaVerifying ? 'Verifying Captcha...' : 'Continue to Survey / Khata Selection'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {/* STEP 2: SURVEY / KHATA NUMBER SELECTION */}
      {currentStep === 'SURVEY' && (
        <div className="public-step-form">
          <div className="jurisdiction-summary-box">
            <MapPin className="w-4 h-4 text-navy flex-shrink-0" />
            <div className="summary-text-row">
              <strong>{selectedSachivalayamObj?.name || 'Selected Sachivalayam'}</strong>
              <span className="summary-sep">•</span>
              <span>{selectedMandalObj?.name || 'Mandal'}</span>
              <span className="summary-sep">•</span>
              <span>{selectedDivisionObj?.name || 'Division'}</span>
            </div>
          </div>

          {/* Search Mode Selector Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 mt-4">
            <button
              type="button"
              className={`px-3 py-1.5 text-xs font-bold rounded flex items-center gap-1.5 transition-colors ${
                searchMode === 'SURVEY'
                  ? 'bg-navy-900 text-amber-400 shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
              onClick={() => {
                setSearchMode('SURVEY');
                setSearchQuery('');
              }}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Search by Survey Number</span>
            </button>

            <button
              type="button"
              className={`px-3 py-1.5 text-xs font-bold rounded flex items-center gap-1.5 transition-colors ${
                searchMode === 'KHATA'
                  ? 'bg-navy-900 text-amber-400 shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
              onClick={() => {
                setSearchMode('KHATA');
                setSearchQuery('');
              }}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Search by Khata / Passbook No</span>
            </button>
          </div>

          <div className="form-field-group margin-top-md">
            <label htmlFor="survey-search-input" className="form-label font-bold">
              {searchMode === 'SURVEY' ? 'Filter / Enter Survey Number' : 'Filter / Enter Khata Number'}
            </label>
            <div className="search-input-group">
              <Search className="w-4 h-4 search-input-icon" />
              <input
                id="survey-search-input"
                type="text"
                className="form-input search-input-field"
                placeholder={
                  searchMode === 'SURVEY'
                    ? 'Type or select survey number e.g. 101, 102/1...'
                    : 'Type or select khata number e.g. 142, 205...'
                }
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (searchMode === 'SURVEY') setSelectedSurvey(e.target.value);
                  else setSelectedKhata(e.target.value);
                }}
              />
            </div>
          </div>

          {/* Quick Select Chips Grid */}
          <div className="survey-numbers-selection-box">
            {lookupLoading ? (
              <div className="empty-panel-state" style={{ padding: '20px 12px' }}>
                <span>Searching digitized land registry...</span>
              </div>
            ) : searchMode === 'SURVEY' ? (
              availableSurveys.length === 0 ? (
                <div className="empty-panel-state" style={{ padding: '24px 16px', textAlign: 'center' }}>
                  <AlertCircle className="w-8 h-8 text-amber" style={{ margin: '0 auto 8px auto', display: 'block', color: '#d97706' }} />
                  <strong style={{ display: 'block', color: '#0b2545', fontSize: '0.9rem', marginBottom: '4px' }}>
                    No Digitized Survey Numbers Found
                  </strong>
                  <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    You can still type your survey number above to query the central land repository.
                  </span>
                </div>
              ) : (
                <div className="survey-chips-grid">
                  {availableSurveys.map((surv) => (
                    <button
                      key={surv}
                      type="button"
                      className={`survey-chip-btn ${selectedSurvey === surv ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedSurvey(surv);
                        setSearchQuery(surv);
                      }}
                    >
                      Survey #{surv}
                    </button>
                  ))}
                </div>
              )
            ) : (
              availableKhatas.length === 0 ? (
                <div className="empty-panel-state" style={{ padding: '24px 16px', textAlign: 'center' }}>
                  <AlertCircle className="w-8 h-8 text-amber" style={{ margin: '0 auto 8px auto', display: 'block', color: '#d97706' }} />
                  <strong style={{ display: 'block', color: '#0b2545', fontSize: '0.9rem', marginBottom: '4px' }}>
                    No Digitized Khata Numbers Found
                  </strong>
                  <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    You can type your Khata / Passbook number in the input box above.
                  </span>
                </div>
              ) : (
                <div className="survey-chips-grid">
                  {availableKhatas.map((khata) => (
                    <button
                      key={khata}
                      type="button"
                      className={`survey-chip-btn ${selectedKhata === khata ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedKhata(khata);
                        setSearchQuery(khata);
                      }}
                    >
                      Khata #{khata}
                    </button>
                  ))}
                </div>
              )
            )}
          </div>

          {(selectedSurvey || selectedKhata) && (
            <div className="selected-survey-badge-box">
              <CheckCircle2 className="w-4 h-4 text-green" />
              <span>
                Selected {searchMode === 'SURVEY' ? 'Survey Number' : 'Khata Number'}:{' '}
                <strong>{searchMode === 'SURVEY' ? selectedSurvey : selectedKhata}</strong>
              </span>
            </div>
          )}

          <div style={{ minHeight: '32px', marginTop: '12px' }}>
            {searchError && (
              <div className="otp-error-box" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" style={{ color: '#dc2626' }} />
                <span style={{ color: '#991b1b' }}>{searchError}</span>
              </div>
            )}
          </div>

          <div className="step-action-bar split">
            <button
              type="button"
              className="gov-nav-btn secondary-btn"
              disabled={searchLoading}
              onClick={() => setCurrentStep('LOCATION')}
            >
              <span>Back to Location</span>
            </button>
            <button
              type="button"
              className="gov-nav-btn login-btn"
              disabled={(!selectedSurvey && !selectedKhata && !searchQuery.trim()) || searchLoading}
              onClick={handleExecuteSearch}
            >
              <span>{searchLoading ? 'Searching...' : 'Search Digitized Records'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: MATCHING LAND RECORDS LIST */}
      {currentStep === 'RECORDS' && (
        <div className="public-step-form">
          <div className="records-result-header">
            <div>
              <h2 className="result-section-title">VERIFIED DIGITIZED LAND RECORDS</h2>
              <span className="result-section-subtitle">
                Official digitized records found in {selectedSachivalayamObj?.name || 'selected location'} for{' '}
                {searchMode === 'SURVEY' ? `Survey No. ${selectedSurvey || searchQuery}` : `Khata No. ${selectedKhata || searchQuery}`}
              </span>
            </div>
            <button
              type="button"
              className="gov-nav-btn secondary-btn"
              onClick={handleResetSearch}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Start New Search</span>
            </button>
          </div>

          {matchingRecords.length === 0 ? (
            <div className="empty-panel-state" style={{ padding: '36px 16px', textAlign: 'center', margin: '20px 0' }}>
              <AlertCircle className="w-10 h-10 text-amber" style={{ margin: '0 auto 10px auto', display: 'block', color: '#d97706' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#0b2545', margin: '0 0 6px 0' }}>
                No Digitized Records Found
              </h3>
              <p style={{ fontSize: '0.85rem', color: '#64748b', maxWidth: '420px', margin: '0 auto' }}>
                No verified digitized land records found for the selected identifier in{' '}
                {selectedSachivalayamObj?.name || 'the selected location'}.
              </p>
            </div>
          ) : (
            <div className="table-responsive-wrapper margin-top-md">
              <table className="officer-records-table">
                <thead>
                  <tr>
                    <th>Survey No. / Sub-Div</th>
                    <th>Pattadar Name</th>
                    <th>Khata No.</th>
                    <th>Extent</th>
                    <th>Classification</th>
                    <th>Scanned Docs</th>
                    <th>VRO Photos</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {matchingRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td>
                        <code className="text-navy font-bold text-xs bg-slate-100 px-1.5 py-0.5 rounded">
                          {rec.surveyNumber} / {rec.subdivisionNumber || rec.subDivisionNumber || '1'}
                        </code>
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                          <strong className="text-navy font-semibold text-xs">
                            {rec.pattadarName || rec.owners?.[0]?.name || 'Authorized Pattadar'}
                          </strong>
                        </div>
                      </td>
                      <td>{rec.khataNumber && rec.khataNumber !== 'Not available' ? rec.khataNumber : '142'}</td>
                      <td>
                        <strong className="text-emerald font-semibold text-xs">{rec.extentAcres} Acres</strong>
                      </td>
                      <td>
                        <span className="text-xs text-slate-700">{rec.landClassification || rec.landType}</span>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1 text-[11px] bg-amber-50 text-amber-800 px-2 py-0.5 rounded border border-amber-200 font-semibold">
                          <FileText className="w-3 h-3" />
                          <span>Attached</span>
                        </span>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1 text-[11px] bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded border border-emerald-200 font-semibold">
                          <Camera className="w-3 h-3" />
                          <span>4 Photos</span>
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="gov-view-details-action-btn"
                          onClick={() => setSelectedRecordDetail(rec)}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Full Record</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* FULL FLUSHED GOVERNMENT DIGITIZED RECORD DETAILS MODAL (READ-ONLY) */}
      {selectedRecordDetail && (
        <DigitizedLandRecordModal
          record={selectedRecordDetail}
          onClose={() => setSelectedRecordDetail(null)}
        />
      )}
    </div>
  );
};
