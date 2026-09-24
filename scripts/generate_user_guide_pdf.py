"""
AuraGraph User Guide PDF Generator
Creates an accessible, publication-grade PDF user manual with the live screenshot,
comprehensive icon-by-icon breakdown, step-by-step installation instructions,
and beginner-friendly usage guides.
"""

import os
import sys
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    Image,
    KeepTogether,
    PageBreak,
    HRFlowable,
)
from reportlab.pdfgen import canvas


class NumberedCanvas(canvas.Canvas):
    """
    Two-pass canvas to dynamically compute and print running headers and 'Page X of Y'.
    """
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, total_pages):
        self.saveState()
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor("#64748B"))

        # Skip running header on page 1 (title page)
        if self._pageNumber > 1:
            self.drawString(54, 750, "AuraGraph User Guide - Accessible Sonification & Spoken Voice Digest")
            self.drawRightString(558, 750, "Universal Web & Image Charts")
            self.setStrokeColor(colors.HexColor("#CBD5E1"))
            self.setLineWidth(0.5)
            self.line(54, 742, 558, 742)

        # Running Footer on all pages
        page_str = f"Page {self._pageNumber} of {total_pages}"
        self.drawString(54, 34, "AuraGraph v1.0.0 - Open-Source Non-Visual Accessibility Extension")
        self.drawRightString(558, 34, page_str)
        self.setStrokeColor(colors.HexColor("#CBD5E1"))
        self.setLineWidth(0.5)
        self.line(54, 46, 558, 46)

        self.restoreState()


def build_pdf(output_path: str, screenshot_path: str):
    doc = SimpleDocTemplate(
        output_path,
        pagesize=letter,
        leftMargin=54,
        rightMargin=54,
        topMargin=54,
        bottomMargin=54,
    )

    styles = getSampleStyleSheet()

    # Custom styles
    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=22,
        leading=26,
        textColor=colors.HexColor('#0F172A'),
        spaceAfter=4,
    )

    subtitle_style = ParagraphStyle(
        'DocSubTitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=11,
        leading=15,
        textColor=colors.HexColor('#D83B7D'),
        spaceAfter=10,
    )

    h1_style = ParagraphStyle(
        'Heading1_Custom',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=13.5,
        leading=17,
        textColor=colors.HexColor('#0F172A'),
        spaceBefore=10,
        spaceAfter=6,
        keepWithNext=True,
    )

    h2_style = ParagraphStyle(
        'Heading2_Custom',
        parent=styles['Heading2'],
        fontName='Helvetica-Bold',
        fontSize=11,
        leading=14.5,
        textColor=colors.HexColor('#D83B7D'),
        spaceBefore=8,
        spaceAfter=4,
        keepWithNext=True,
    )

    body_style = ParagraphStyle(
        'Body_Custom',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor('#334155'),
        spaceAfter=5,
    )

    body_bold = ParagraphStyle(
        'Body_Bold',
        parent=body_style,
        fontName='Helvetica-Bold',
    )

    callout_style = ParagraphStyle(
        'Callout_Text',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor('#1E293B'),
    )

    table_header = ParagraphStyle(
        'TableHeader',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8,
        leading=10.5,
        textColor=colors.white,
    )

    table_cell = ParagraphStyle(
        'TableCell',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        leading=10.5,
        textColor=colors.HexColor('#1E293B'),
    )

    table_cell_bold = ParagraphStyle(
        'TableCellBold',
        parent=table_cell,
        fontName='Helvetica-Bold',
    )

    code_inline = ParagraphStyle(
        'CodeInline',
        parent=table_cell,
        fontName='Courier-Bold',
        textColor=colors.HexColor('#D83B7D'),
    )

    story = []

    # =========================================================================
    # PAGE 1: TITLE, EXECUTIVE OVERVIEW, AND STEP-BY-STEP INSTALLATION
    # =========================================================================
    story.append(Paragraph("AuraGraph: Complete User & Beginner's Guide", title_style))
    story.append(Paragraph("Non-Visual Chart Sonification, Spoken Voice Digest & Multimodal Accessibility", subtitle_style))
    story.append(HRFlowable(width="100%", thickness=1.5, color=colors.HexColor("#F2619C"), spaceAfter=8))

    story.append(Paragraph("1. Introduction & What is AuraGraph?", h1_style))
    intro_p = (
        "<b>AuraGraph</b> is an intelligent web accessibility tool engineered for blind, low-vision, "
        "and neurodivergent computer users. On the web today, millions of data visualizations (bar graphs, line charts, "
        "pie charts) are completely inaccessible--screen readers typically announce vague alt-text like <i>'Image of graph'</i> "
        "without conveying the trends, data points, or conclusions.<br/><br/>"
        "AuraGraph bridges this gap by automatically converting any chart on the internet into an intuitive "
        "<b>3-tier non-visual experience</b>: (1) a rapid musical audio overview representing values as musical pitch curves, "
        "(2) a natural spoken voice digest that <b>identifies the exact chart type first</b> and explains key trends, and "
        "(3) a granular coordinate breakdown with accessible tabular views and keyboard navigation."
    )
    story.append(Paragraph(intro_p, body_style))

    # Core Features Callout
    key_features_data = [[
        Paragraph(
            "<b>Key Highlights for Users:</b><br/>"
            "- <b>Curated High-Contrast Visual Palette:</b> Styled in vibrant <i>Raspberry Rose (#F2619C)</i> primary accents, <i>Soft Lilac (#E7BEF8)</i> shape digests, <i>Blueberry Milk (#93ABD9)</i> detail reports, and <i>Lemon Cream (#EDE986)</i> high-visibility key indicators.<br/>"
            "- <b>Dual Ingestion:</b> Sonifies interactive JavaScript web charts (Chart.js, ECharts, Highcharts) AND static raster images (PNG, JPEG, Google Search images, screenshots) via Google Gemini Vision AI.<br/>"
            "- <b>Automatic Chart Type Identification:</b> AuraGraph always explicitly speaks whether a visualization is a <i>bar graph</i>, <i>line graph</i>, <i>pie chart</i>, <i>scatter plot</i>, or <i>area chart</i> before describing the data.<br/>"
            "- <b>⚡ Auto-Play on Detection:</b> Users can enable the Auto-Play toggle in the extension popup or floating bar so that the moment any chart is detected in the browser, the sound overview automatically starts playing hands-free.<br/>"
            "- <b>WCAG 2.1 AA Compliance:</b> Instant audio cutoff (&lt;100ms), screen reader live regions, roving tabindex, and full keyboard operability.",
            callout_style
        )
    ]]
    callout_table = Table(key_features_data, colWidths=[504])
    callout_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#FDF2F8")),
        ('BORDER', (0, 0), (-1, -1), 0.75, colors.HexColor("#FBCFE8")),
        ('PADDING', (0, 0), (-1, -1), 6),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
    ]))
    story.append(callout_table)
    story.append(Spacer(1, 8))

    # Section 2: Installation
    story.append(Paragraph("2. Step-by-Step Installation & Setup (Beginner Friendly)", h1_style))
    story.append(Paragraph("Follow these 5 simple steps to get AuraGraph running on your computer:", body_style))

    steps_data = [
        [
            Paragraph("<b>Step 1</b>", table_cell_bold),
            Paragraph("<b>System Prerequisites:</b> Ensure you have <b>Node.js (v18+)</b> and <b>pnpm</b> installed on your computer. You also need Google Chrome or any Chromium-based browser (Brave, Microsoft Edge).", table_cell)
        ],
        [
            Paragraph("<b>Step 2</b>", table_cell_bold),
            Paragraph("<b>Build All Packages:</b> Open your terminal in the project root directory and run:<br/>"
                      "<code>pnpm install</code> &nbsp;followed by&nbsp; <code>pnpm build</code><br/>"
                      "This compiles the core sonification engine, the vision client, and packages the Chrome extension into <code>apps/extension/dist/</code>.", table_cell)
        ],
        [
            Paragraph("<b>Step 3</b>", table_cell_bold),
            Paragraph("<b>Load Extension in Google Chrome:</b><br/>"
                      "1. Open Chrome and enter <code>chrome://extensions</code> in the address bar.<br/>"
                      "2. Turn on <b>Developer mode</b> using the toggle switch in the top-right corner.<br/>"
                      "3. Click the <b>Load unpacked</b> button in the top-left.<br/>"
                      "4. Select the build directory: <code>blind/apps/extension/dist</code>.<br/>"
                      "5. The <b>AuraGraph Extension</b> card is now installed and active.", table_cell)
        ],
        [
            Paragraph("<b>Step 4</b>", table_cell_bold),
            Paragraph("<b>Configure Gemini AI Vision Key:</b><br/>"
                      "To enable AI scanning on static chart images, make sure your Google AI Studio Gemini API key is configured in <code>apps/server/.env</code>:<br/>"
                      "<code>PORT=8787</code><br/>"
                      "<code>GEMINI_API_KEY=your_actual_gemini_key</code><br/>"
                      "<code>GEMINI_MODEL=gemini-3-flash-preview</code>", table_cell)
        ],
        [
            Paragraph("<b>Step 5</b>", table_cell_bold),
            Paragraph("<b>Start the Vision AI Proxy Server:</b><br/>"
                      "In your terminal, start the local server daemon by running:<br/>"
                      "<code>pnpm --filter @auragraph/server dev</code><br/>"
                      "The terminal will output: <code>AuraGraph Vision AI Server listening on http://localhost:8787</code>. Keep this running in the background when browsing.", table_cell)
        ]
    ]

    steps_table = Table(steps_data, colWidths=[52, 452])
    steps_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#FFFFFF")),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
        ('BACKGROUND', (0, 0), (0, -1), colors.HexColor("#F8FAFC")),
        ('PADDING', (0, 0), (-1, -1), 4.5),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    story.append(steps_table)

    # =========================================================================
    # PAGE 2: VISUAL INTERFACE TOUR & SCREENSHOT BREAKDOWN (PART 1)
    # =========================================================================
    story.append(PageBreak())
    story.append(Paragraph("3. Visual Interface & Live Control Panel Tour", h1_style))
    panel_desc = (
        "When AuraGraph detects a chart on a webpage--or when an image chart is scanned with Vision AI--the "
        "accessible floating control panel and status badge appear on screen. Below is the live screenshot captured from Google Chrome:"
    )
    story.append(Paragraph(panel_desc, body_style))
    story.append(Spacer(1, 4))

    # Embed the screenshot
    if os.path.exists(screenshot_path):
        img = Image(screenshot_path, width=480, height=231)
        story.append(img)
        caption_style = ParagraphStyle(
            'ImgCaption',
            parent=styles['Normal'],
            fontName='Helvetica-Oblique',
            fontSize=7.5,
            leading=9.5,
            textColor=colors.HexColor('#64748B'),
            alignment=1, # Center
            spaceAfter=8,
            spaceBefore=3,
        )
        story.append(Paragraph("Figure 1: Live Chrome browser session sonifying an 'Average monthly rainfall' dual-series line graph with AuraGraph floating controls.", caption_style))

    story.append(Paragraph("Detailed Icon & Button Reference (Primary Controls)", h2_style))

    icons_part1 = [
        [
            Paragraph("<b>Control / Element</b>", table_header),
            Paragraph("<b>Location / Shortcut</b>", table_header),
            Paragraph("<b>Functionality & Accessibility Behavior</b>", table_header),
        ],
        [
            Paragraph("<b>[AI Active] Badge</b><br/>(Pill Badge)", table_cell_bold),
            Paragraph("Top-Right of Chart<br/>Shortcut: <code>Space</code>", table_cell),
            Paragraph("<b>Live Scan Status Indicator:</b><br/>"
                      "- <b>Green (AI Active - Press Space):</b> Chart is successfully ingested and ready for audio sonification.<br/>"
                      "- <b>Spinning (Scanning Chart...):</b> Gemini Vision AI is analyzing image pixels and extracting data series.<br/>"
                      "- <b>Yellow / Red (Scan Failed):</b> Indicates server offline or quota limit. Hovering reveals diagnostic tooltip.", table_cell),
        ],
        [
            Paragraph("<b>[Overview] Button</b><br/>(Raspberry Rose)", table_cell_bold),
            Paragraph("Primary Action<br/>Shortcut: <code>Space</code>", table_cell),
            Paragraph("<b>Tier 1 Auditory Curve:</b> Sweeps through the entire dataset from start to end in 3-5 seconds. Values are mapped directly to pitch frequency: high peaks sound as high notes, troughs sound as low bass notes. Spatial stereo panning moves sound from the left ear to the right ear.", table_cell),
        ],
        [
            Paragraph("<b>[Shape] Button</b><br/>(Soft Lilac)", table_cell_bold),
            Paragraph("Primary Action<br/>Shortcut: <code>S</code>", table_cell),
            Paragraph("<b>Tier 2 Spoken Shape Digest:</b> Speaks a clear voice summary of the curve. <b>Crucially, AuraGraph speaks the graph type first</b> (e.g. <i>'This is a line graph titled Average monthly rainfall...'</i>), followed by overall direction, global maximum position, and key inflection points.", table_cell),
        ],
        [
            Paragraph("<b>[Details] Button</b><br/>(Blueberry Milk)", table_cell_bold),
            Paragraph("Primary Action<br/>Shortcut: <code>D</code>", table_cell),
            Paragraph("<b>Tier 3 Detailed Statistical Report:</b> Speaks a comprehensive breakdown. It explicitly announces the graph type first, followed by start value, end value, maximum peak with coordinates, minimum trough, mean average, and net percentage delta.", table_cell),
        ],
        [
            Paragraph("<b>[Stop] Button</b><br/>(Crimson Red)", table_cell_bold),
            Paragraph("Emergency Cutoff<br/>Shortcut: <code>Esc</code>", table_cell),
            Paragraph("<b>Sub-100ms Instant Mute:</b> Immediately stops all Web Audio oscillators and cancels browser speech synthesis, fulfilling WCAG 1.4.2 audio control requirements to prevent audio overlap.", table_cell),
        ],
    ]

    t_part1 = Table(icons_part1, colWidths=[110, 105, 289])
    t_part1.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#1A1122")),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor("#FDF8FC")]),
        ('PADDING', (0, 0), (-1, -1), 4.5),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    story.append(t_part1)

    # =========================================================================
    # PAGE 3: VISUAL INTERFACE TOUR (PART 2) & LIVE BROWSER WORKFLOW
    # =========================================================================
    story.append(PageBreak())
    story.append(Paragraph("Detailed Icon & Button Reference (Secondary & Utility Controls)", h2_style))

    icons_part2 = [
        [
            Paragraph("<b>Control / Element</b>", table_header),
            Paragraph("<b>Location / Shortcut</b>", table_header),
            Paragraph("<b>Functionality & Accessibility Behavior</b>", table_header),
        ],
        [
            Paragraph("<b>[Prev] / [Next]</b><br/>(Stepper Buttons)", table_cell_bold),
            Paragraph("Center Controls<br/>Shortcut: <code>Left / Right Arrow</code>", table_cell),
            Paragraph("<b>Point-by-Point Navigation:</b> Steps through individual data points one at a time. Each step plays a discrete pitch for that specific value and updates the screen reader live region with coordinates (e.g. <i>'May, 1.7 inches'</i>).", table_cell),
        ],
        [
            Paragraph("<b>[Data Table]</b><br/>(Toggle Button)", table_cell_bold),
            Paragraph("Center Control<br/>Shortcut: <code>T</code>", table_cell),
            Paragraph("<b>Accessible Table & CSV:</b> Toggles an accessible semantic HTML table with <code>&lt;th scope='col'&gt;</code> headers and provides a one-click CSV export button for offline spreadsheet inspection.", table_cell),
        ],
        [
            Paragraph("<b>[Auto-Play] Toggle</b><br/>(Toolbar & Popup)", table_cell_bold),
            Paragraph("Control Bar / Popup<br/>Shortcut: <code>Shift + A</code>", table_cell),
            Paragraph("<b>Auto-Play on Detection:</b> When switched ON, AuraGraph automatically plays the Tier 1 sound overview as soon as a graph is detected on the page or when an image is scanned with Vision AI--hands-free!", table_cell),
        ],
        [
            Paragraph("<b>Speed Slider</b><br/>(e.g. 0.50x)", table_cell_bold),
            Paragraph("Slider Bar<br/>Shortcut: <code>[ / ]</code>", table_cell),
            Paragraph("<b>Tempo Control:</b> Dynamically scales playback speed from 0.50x (slow analytical inspection) up to 3.00x (rapid scanning) with live visual and vocal confirmation.", table_cell),
        ],
        [
            Paragraph("<b>Series Selectors:</b><br/>All / (1) City 1 / (2) City 2", table_cell_bold),
            Paragraph("Series Filter Bar<br/>Shortcut: <code>1 - 9</code>", table_cell),
            Paragraph("<b>Multi-Series Harmonization:</b> Select <b>All</b> to hear polyphonic multi-line chords (each line assigned a unique instrument timbre), or click a specific pill like <b>(1) City 1</b> to solo that individual line.", table_cell),
        ],
        [
            Paragraph("<b>Help (?) & Calibrate</b><br/>(Header Utility Icons)", table_cell_bold),
            Paragraph("Top-Right Header<br/>Shortcut: <code>?</code>", table_cell),
            Paragraph("<b>Help & Reference Audio:</b> Clicking <b>?</b> opens a keyboard/touch shortcuts cheat-sheet dialog. Clicking the stopwatch icon plays a calibrated 440 Hz reference tone (concert pitch A4) for volume calibration.", table_cell),
        ],
        [
            Paragraph("<b>Status Bar & Provenance</b><br/>(Bottom Bar)", table_cell_bold),
            Paragraph("Bottom Overlay<br/>Live Region", table_cell),
            Paragraph("<b>Status & Provenance:</b> Left side shows dynamic prompt instructions (<i>'Ready - Space for sound overview...'</i>). Right side indicates extraction confidence (<i>'Source: direct-input - 100% confidence'</i>).", table_cell),
        ],
    ]

    t_part2 = Table(icons_part2, colWidths=[110, 105, 289])
    t_part2.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#0F172A")),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
        ('PADDING', (0, 0), (-1, -1), 4.5),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    story.append(t_part2)
    story.append(Spacer(1, 10))

    # Section 4: Live Browser Step-by-Step Workflow
    story.append(Paragraph("4. Live In-Browser Usage Guide: Step-by-Step Workflow", h1_style))
    story.append(Paragraph("Here is how any user--including a complete beginner--uses AuraGraph on a live webpage:", body_style))

    workflow_data = [
        [
            Paragraph("<b>Phase 1: Discovery</b>", table_cell_bold),
            Paragraph("Navigate to any webpage with charts (such as Google Images, Wikipedia, financial sites, or dashboards). "
                      "AuraGraph automatically detects interactive charts (Canvas, SVG) and static chart images. "
                      "When detected, an audio chime sounds and the green <b>[AI Active - Press Space]</b> badge appears.", table_cell),
        ],
        [
            Paragraph("<b>Phase 2: Instant Gist (Tier 1)</b>", table_cell_bold),
            Paragraph("Press <b>Space</b> (or if <b>Auto-Play</b> toggle is ON, audio starts automatically upon detection!). "
                      "In 3 to 5 seconds, an audio pitch curve sweeps from your left ear to your right ear, giving an instant mental image.", table_cell),
        ],
        [
            Paragraph("<b>Phase 3: Spoken Understanding (Tier 2)</b>", table_cell_bold),
            Paragraph("Press <b>S</b> for Shape Digest. The system announces: <i>'Playing landmark digest. This is a line graph titled Average monthly rainfall...'</i> "
                      "It explains the overall trend, where the maximum peak occurred, and any significant shifts.", table_cell),
        ],
        [
            Paragraph("<b>Phase 4: Granular Inspection (Tier 3)</b>", table_cell_bold),
            Paragraph("Press <b>D</b> for Detailed Stats (reads coordinates, max, min, average). "
                      "Use <b>Left / Right Arrow</b> to step through month by month. Each step plays the exact note and reads the value.", table_cell),
        ],
        [
            Paragraph("<b>Phase 5: Tabular Export</b>", table_cell_bold),
            Paragraph("Press <b>T</b> to display the accessible HTML table. You can navigate it using standard screen reader table commands or click <b>Download CSV</b>.", table_cell),
        ],
    ]

    wf_table = Table(workflow_data, colWidths=[120, 384])
    wf_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#FFFFFF")),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ('BACKGROUND', (0, 0), (0, -1), colors.HexColor("#F1F5F9")),
        ('PADDING', (0, 0), (-1, -1), 5),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    story.append(wf_table)

    # =========================================================================
    # PAGE 4: 3-TIER ARCHITECTURE & SUPPORTED GRAPH TYPES
    # =========================================================================
    story.append(PageBreak())
    story.append(Paragraph("5. The 3-Tier Sonification Architecture Explained", h1_style))
    tier_desc = (
        "Sighted users process data visualizations hierarchically: first seeing the general shape in under a second, "
        "then noting peaks and trends, and finally reading exact numbers. AuraGraph mirrors this cognitive hierarchy "
        "using three specialized audio tiers:"
    )
    story.append(Paragraph(tier_desc, body_style))

    tiers_data = [
        [
            Paragraph("<b>Tier</b>", table_header),
            Paragraph("<b>Modality & Method</b>", table_header),
            Paragraph("<b>User Experience & Benefits</b>", table_header),
        ],
        [
            Paragraph("<b>Tier 1:<br/>Sound Overview</b>", table_cell_bold),
            Paragraph("Musical Pitch Curves & Stereo Pan", table_cell),
            Paragraph("<b>Auditory Glance (3-5 sec):</b> Translates numerical heights into musical frequencies (Pentatonic/Diatonic scale). Higher values = higher frequencies. Stereo panning moves from left ear to right ear. Delivers instant intuitive shape recognition with zero verbal fatigue.", table_cell),
        ],
        [
            Paragraph("<b>Tier 2:<br/>Shape Voice Digest</b>", table_cell_bold),
            Paragraph("Spoken Natural Language Digest", table_cell),
            Paragraph("<b>Verbal Narrative:</b> Uses Web Speech Synthesis. <b>Always announces the graph type first</b> (e.g. <i>'This is a bar graph titled...'</i> or <i>'This is a line graph titled...'</i>), followed by overall trend, peak location, and key inflections. Pure spoken voice--no musical distraction.", table_cell),
        ],
        [
            Paragraph("<b>Tier 3:<br/>Details Breakdown</b>", table_cell_bold),
            Paragraph("Statistical Voice & Point Stepping", table_cell),
            Paragraph("<b>Deep Quantitative Report:</b> Announces graph type first, then speaks exact statistical indicators: global maximum, minimum trough, mean average, and net change percentage. Arrow keys allow precise point-by-point inspection.", table_cell),
        ],
    ]

    tiers_table = Table(tiers_data, colWidths=[75, 125, 304])
    tiers_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#D83B7D")),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor("#FDF8FC")]),
        ('PADDING', (0, 0), (-1, -1), 5.5),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    story.append(tiers_table)
    story.append(Spacer(1, 10))

    # Section 6: Supported Graph Types
    story.append(Paragraph("6. Supported Graph Types & Voice Phrasing", h1_style))
    story.append(Paragraph(
        "AuraGraph automatically adapts its sonification engine and spoken voice phrasing based on the chart geometry:",
        body_style
    ))

    types_data = [
        [
            Paragraph("<b>Chart Type</b>", table_header),
            Paragraph("<b>Voice Type Announcement</b>", table_header),
            Paragraph("<b>Sonification Audio Adaptation</b>", table_header),
        ],
        [
            Paragraph("<b>Bar Graph</b>", table_cell_bold),
            Paragraph("<i>'This is a bar graph titled...'</i>", table_cell),
            Paragraph("Distinct percussive tones for each bar height, cleanly separated to prevent blurred continuous frequency glides.", table_cell),
        ],
        [
            Paragraph("<b>Line Graph</b>", table_cell_bold),
            Paragraph("<i>'This is a line graph titled...'</i>", table_cell),
            Paragraph("Smooth continuous frequency contours tracking time-series fluctuations, inflections, and slopes.", table_cell),
        ],
        [
            Paragraph("<b>Pie / Donut Chart</b>", table_cell_bold),
            Paragraph("<i>'This is a pie chart titled...'</i>", table_cell),
            Paragraph("Clockwise slice progression mapping percentage share to pitch harmonics and announcing slice categories.", table_cell),
        ],
        [
            Paragraph("<b>Scatter Plot</b>", table_cell_bold),
            Paragraph("<i>'This is a scatter plot titled...'</i>", table_cell),
            Paragraph("Point cluster sonification emphasizing spatial distribution density, correlation slope, and isolated outliers.", table_cell),
        ],
        [
            Paragraph("<b>Area Chart</b>", table_cell_bold),
            Paragraph("<i>'This is an area chart titled...'</i>", table_cell),
            Paragraph("Rich polyphonic resonance emphasizing cumulative volume and filled magnitude under the boundary curve.", table_cell),
        ],
    ]

    types_table = Table(types_data, colWidths=[90, 160, 254])
    types_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#7C3AED")),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor("#FDF8FC")]),
        ('PADDING', (0, 0), (-1, -1), 5),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    story.append(types_table)

    # =========================================================================
    # PAGE 5: SHORTCUTS MATRIX, TROUBLESHOOTING & SUPPORT
    # =========================================================================
    story.append(PageBreak())
    story.append(Paragraph("7. Complete Keyboard & Touch Shortcuts Reference", h1_style))
    story.append(Paragraph("AuraGraph is 100% operable using keyboard shortcuts and mobile touch gestures:", body_style))

    kb_data = [
        [
            Paragraph("<b>Action</b>", table_header),
            Paragraph("<b>Keyboard Shortcut</b>", table_header),
            Paragraph("<b>Mobile Touch Gesture</b>", table_header),
            Paragraph("<b>Engine Behavior</b>", table_header),
        ],
        [
            Paragraph("<b>Sound Overview</b>", table_cell_bold),
            Paragraph("<code>Space</code>", table_cell),
            Paragraph("Double-Tap with 1 finger", table_cell),
            Paragraph("Plays Tier 1 continuous pitch frequency overview.", table_cell),
        ],
        [
            Paragraph("<b>Shape Voice Digest</b>", table_cell_bold),
            Paragraph("<code>S</code>", table_cell),
            Paragraph("Three-Finger Tap", table_cell),
            Paragraph("Speaks chart type announcement & trend narrative.", table_cell),
        ],
        [
            Paragraph("<b>Detailed Stats</b>", table_cell_bold),
            Paragraph("<code>D</code>", table_cell),
            Paragraph("Long Press (hold 600ms)", table_cell),
            Paragraph("Speaks coordinates, max/min, and statistical averages.", table_cell),
        ],
        [
            Paragraph("<b>Step Backward / Forward</b>", table_cell_bold),
            Paragraph("<code>Left / Right Arrow</code>", table_cell),
            Paragraph("Swipe Left / Swipe Right", table_cell),
            Paragraph("Steps one data point with tone and coordinate announcement.", table_cell),
        ],
        [
            Paragraph("<b>Jump Landmark</b>", table_cell_bold),
            Paragraph("<code>L / Shift + L</code>", table_cell),
            Paragraph("Swipe Up / Swipe Down", table_cell),
            Paragraph("Jumps cursor directly to nearest peak, trough, or inflection.", table_cell),
        ],
        [
            Paragraph("<b>Toggle Data Table</b>", table_cell_bold),
            Paragraph("<code>T</code>", table_cell),
            Paragraph("Tap 'Data Table' button", table_cell),
            Paragraph("Opens semantic table for screen reader virtual cursor.", table_cell),
        ],
        [
            Paragraph("<b>Emergency Stop</b>", table_cell_bold),
            Paragraph("<code>Escape</code>", table_cell),
            Paragraph("Two-Finger Tap or 'Stop'", table_cell),
            Paragraph("Mutes all audio oscillators and cancels speech in &lt;100ms.", table_cell),
        ],
        [
            Paragraph("<b>Toggle Auto-Play</b>", table_cell_bold),
            Paragraph("<code>Shift + A</code>", table_cell),
            Paragraph("Tap 'Auto-Play' button / switch", table_cell),
            Paragraph("Toggles automatic sound overview playback on chart detection.", table_cell),
        ],
        [
            Paragraph("<b>Speed Adjustment</b>", table_cell_bold),
            Paragraph("<code>[ / ]</code>", table_cell),
            Paragraph("Drag speed slider", table_cell),
            Paragraph("Slows down or speeds up playback (0.50x to 3.00x).", table_cell),
        ],
    ]

    kb_table = Table(kb_data, colWidths=[95, 85, 120, 204])
    kb_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#0F172A")),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
        ('PADDING', (0, 0), (-1, -1), 4.5),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    story.append(kb_table)
    story.append(Spacer(1, 10))

    # Section 8: Troubleshooting & FAQ
    story.append(Paragraph("8. Troubleshooting & Common Questions", h1_style))

    faq_data = [
        [
            Paragraph("<b>Symptom</b>", table_header),
            Paragraph("<b>Root Cause</b>", table_header),
            Paragraph("<b>Step-by-Step Fix</b>", table_header),
        ],
        [
            Paragraph("<b>Badge shows 'AI Scan Failed'</b>", table_cell_bold),
            Paragraph("1. Server is offline on port 8787.<br/>2. Google Gemini API quota hit.", table_cell),
            Paragraph("1. Start the server: <code>pnpm --filter @auragraph/server dev</code>.<br/>"
                      "2. Verify API key in <code>apps/server/.env</code>.<br/>"
                      "3. Hover over the badge to read the exact diagnostic tooltip.", table_cell),
        ],
        [
            Paragraph("<b>No audio when pressing Space</b>", table_cell_bold),
            Paragraph("Browser autoplay policy blocked audio context.", table_cell),
            Paragraph("Click anywhere on the webpage or press any button to unlock the browser Web Audio context.", table_cell),
        ],
        [
            Paragraph("<b>Chart not automatically detected</b>", table_cell_bold),
            Paragraph("Image loaded dynamically or inside a cross-domain iframe.", table_cell),
            Paragraph("Right-click directly on the image and choose <b>'Sonify Chart with AuraGraph AI'</b> from the Chrome context menu.", table_cell),
        ],
    ]

    faq_table = Table(faq_data, colWidths=[110, 140, 254])
    faq_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#0F172A")),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
        ('PADDING', (0, 0), (-1, -1), 4.5),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    story.append(faq_table)
    story.append(Spacer(1, 10))

    # Closing Support Card
    closing_data = [[
        Paragraph(
            "<b>Open-Source Community & Support:</b><br/>"
            "AuraGraph is dedicated to universal data accessibility for all internet users. "
            "For full source code, updates, documentation, or to submit feature requests and bug reports, "
            "visit our GitHub repository at: <b>https://github.com/Durgadevi2606/auragraph</b>",
            callout_style
        )
    ]]
    closing_table = Table(closing_data, colWidths=[504])
    closing_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#F8FAFC")),
        ('BORDER', (0, 0), (-1, -1), 0.75, colors.HexColor("#CBD5E1")),
        ('PADDING', (0, 0), (-1, -1), 6),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
    ]))
    story.append(closing_table)

    # Build the document
    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"Successfully generated PDF at: {output_path}")


if __name__ == '__main__':
    root_pdf = "c:/projectsdih/blind/AuraGraph_User_Guide.pdf"
    docs_pdf = "c:/projectsdih/blind/docs/AuraGraph_User_Guide.pdf"
    img_path = "c:/projectsdih/blind/docs/images/extension-live-controls.png"

    os.makedirs("c:/projectsdih/blind/docs", exist_ok=True)
    os.makedirs("c:/projectsdih/blind/docs/images", exist_ok=True)

    build_pdf(root_pdf, img_path)
    build_pdf(docs_pdf, img_path)
