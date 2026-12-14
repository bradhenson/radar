<script lang="ts">
  // Fixed coordinates prevent a new sky being drawn on theme changes.
  const stars = Array.from({ length: 85 }, (_, i) => ({
    x: 340 + (i * 179) % 859, y: (i * i * 37 + 19) % 81,
    radius: i % 5 === 0 ? 1.1 : .65, opacity: .35 + (i % 7) * .09
  }));
</script>

<!-- The horizon scales with the masthead height. Keep the tower and moon
     at their natural proportions when the edges of the scene are cropped. -->
<div class="coast" aria-hidden="true">
  <svg viewBox="0 0 1600 160" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="var(--zenith)"/>
        <stop offset=".58" stop-color="var(--horizon)"/>
        <stop offset="1" stop-color="var(--sea)"/>
      </linearGradient>
      <linearGradient id="water" x2="0" y2="1">
        <stop stop-color="var(--waterline)"/><stop offset="1" stop-color="var(--sea)"/>
      </linearGradient>
      <radialGradient id="afterglow">
        <stop stop-color="var(--glow)" stop-opacity=".97"/>
        <stop offset="1" stop-color="var(--glow)" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="beam">
        <stop stop-color="#ffe5ac" stop-opacity="0"/>
        <stop offset="1" stop-color="#fff1c3" stop-opacity=".85"/>
      </linearGradient>
      <path id="fir" d="M0 0 -3 9 -1 8 -5 16 -2 15 -7 23 -1 22 -1 25 1 25 1 22 7 23 2 15 5 16 1 8 3 9Z"/>
      <g id="grove">
        <use href="#fir" transform="translate(0 9) scale(.75)"/>
        <use href="#fir" transform="translate(6 2)"/>
        <use href="#fir" transform="translate(13 11) scale(.64)"/>
        <use href="#fir" transform="translate(20 -5) scale(1.28)"/>
        <use href="#fir" transform="translate(28 6) scale(.88)"/>
        <use href="#fir" transform="translate(36 1) scale(1.1)"/>
      </g>
    </defs>
    <path fill="url(#sky)" d="M0 0H1600V160H0Z"/>
    <ellipse cx="718" cy="90" rx="338" ry="142" fill="url(#afterglow)"/>
    <g class="night" fill="#fcffff">
      {#each stars as star}
        <circle cx={star.x} cy={star.y} r={star.radius} opacity={star.opacity}/>
      {/each}
      <path d="M734 19a20 20 0 1 0 16 32 19 19 0 0 1-16-32Z" fill="#fff4d7"/>
      <path d="M640 23l1 4 4 1-4 1-1 4-1-4-4-1 4-1Zm371 6 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>
    </g>
    <circle class="day" cx="724" cy="70" r="29" fill="#fff6d2"/>
    <path fill="var(--cloud)" opacity=".55" d="M410 57q66-7 94-5 30-8 80 0l79 5ZM758 69l38-4q17-4 43 0l63 4ZM645 78l29-3q12-5 37-1l56 4ZM885 36l93-6q14-6 41-3l80 9Z"/>
    <path fill="var(--far)" d="M0 24H352L440 53 477 50 506 59 535 54 564 65 610 71 639 66 660 73 665 72 687 81 710 86 757 85 796 72 806 74 828 68 848 71 909 58 972 61 1044 46 1100 21H1600V110H0Z"/>
    <path fill="var(--mid)" d="M0 48H383L445 63 502 63 531 70 548 68 584 82 601 83 638 78 680 91 701 93 723 104 782 92 817 93 929 63 985 74 1029 59 1086 62 1170 16H1600V115H0Z"/>
    <path fill="url(#water)" d="M0 101H1600V160H0Z"/>
    <path stroke="var(--ripple)" stroke-linecap="round" opacity=".66" d="M698 104h55m-63 3h30m10 1h12m-31 3h23m-2 3h23m-53 3h28m-13 4h25m-41 5h17m3 5h14m-20 8h7m-34 7h24m74-42h36m-212 22h62m86-5h49m-162-7h37m92 25h60m-34-7h20"/>
    <path d="M481 60H0V121H687L668 115 629 107 603 105 580 99 566 92 539 90 515 79Z" fill="var(--near)"/>
    <g fill="var(--near)">
      <use href="#grove" transform="translate(535 78) scale(.57)"/>
      <use href="#grove" transform="translate(559 85) scale(.48)"/>
      <use href="#grove" transform="translate(578 92) scale(.38)"/>
    </g>
    <path d="M0 44H384L429 79 471 91 501 112 541 119 568 134 619 147 646 160H0Z" fill="#123443"/>
    <g fill="#123443">
      <use href="#grove" transform="translate(429 50) scale(1.7)"/>
      <use href="#grove" transform="translate(485 85) scale(1.26)"/>
      <use href="#grove" transform="translate(534 104)"/>
    </g>
    <!-- Lighthouse, lantern room and keeper's cottage -->
    <path fill="url(#beam)" d="M657 7 901 39V45L650 66Z"/>
    <ellipse cx="901" cy="42" rx="37" ry="29" fill="url(#afterglow)" opacity=".7"/>
    <g transform="translate(901 42)">
      <path d="M-7 9H7L13 65H-13Z" fill="#fff1cc"/>
      <path d="M-8 23H8L9 34H-9ZM-11 48H11L12 59H-12Z" fill="#d97152"/>
      <path d="M0 9H7L13 65H2Z" fill="#1e4250" opacity=".67"/>
      <path d="M-11 6H11V9H-11ZM-7 6V-5L0-12 7-5V6ZM-3 14H0V20H-3ZM-4 37H-1V44H-4Z" fill="#102f3d"/>
      <path fill="#ffed98" d="M-5-4H5V4H-5Z"/>
      <path stroke="#153946" fill="none" d="M0-10V-17M-10 7V1H10V7M2-5V6"/>
      <path fill="#efdbb2" d="M12 63V49L21 42 30 49V63Z"/>
      <path fill="#133341" d="M10 50 20 40H39L48 51H45V64H28V50L20 44 13 51Z"/>
      <path fill="#ffe2a3" d="M33 53H37V58H33ZM18 52H22V60H18Z"/>
    </g>
    <g fill="#0d2b38">
      <path d="M758 160 790 153 801 146 825 142 837 126 859 121 870 108 895 101 959 103 985 91 1047 88 1130 44H1600V160Z"/>
      <use href="#grove" transform="translate(949 84) scale(.83)"/>
      <use href="#grove" transform="translate(983 62) scale(1.25)"/>
      <use href="#grove" transform="translate(1022 45) scale(1.84)"/>
      <use href="#grove" transform="translate(1084 7) scale(2.6)"/>
      <path d="m768 118 13 0-3 3h-7Z"/>
    </g>
    <path fill="#fff2d2" d="M774 105V117H768ZM775 109 780 117H775Z"/>
    <path fill="var(--rock)" d="M799 151 838 128 859 123 834 143 816 145ZM850 138 870 110 894 104 876 116 871 128ZM879 136 890 116 908 109 892 123ZM862 146 887 142 865 152 831 156Z"/>
    <path stroke="var(--near)" fill="none" stroke-width="1.7" stroke-linecap="round" d="M607 37q6-1 10 4 2-6 9-7m-42 16q5-1 7 3 2-4 7-5m28 7q4 0 7 3 1-4 6-5"/>
  </svg>
</div>

<style>
  .coast {
    position: absolute; inset: 0; overflow: hidden; pointer-events: none;
    container-type: inline-size;
    background: #123342;
    --zenith: #78b8c4; --horizon: #ffcca0; --glow: #ffad69; --cloud: #fff1d4;
    --far: #b6968b; --mid: #6b8b92; --near: #325969; --rock: #356073;
    --waterline: #abd1c8; --sea: #347786; --ripple: #fff1c4;
  }
  svg {
    position: absolute; height: 100%; width: auto; left: 50%; transform: translateX(-50%);
    mask-image: linear-gradient(90deg, transparent 3%, black 32% 68%, transparent 97%);
  }
  .coast::after {
    content: ""; position: absolute; inset: 0;
    background: linear-gradient(90deg,#102e3d 0%,#102e3ded 12%,#102e3d00 38% 62%,#102e3dcb 81%,#102e3d);
  }
  .night { display: none; }
  :global([data-theme="dark"]) .coast {
    --zenith: #0b213f; --horizon: #46879f; --glow: #96dad0; --cloud: #7ab3c0;
    --far: #3e7189; --mid: #25516e; --near: #183e56; --rock: #215068;
    --waterline: #48889a; --sea: #0f3956; --ripple: #a0e5df;
  }
  :global([data-theme="dark"]) .day { display: none; }
  :global([data-theme="dark"]) .night { display: block; }
  @container (max-width: 52rem) {
    svg { left: 46%; }
  }
  @container (max-width: 36rem) {
    svg { left: 64%; }
  }
  @media print, (forced-colors: active) {
    .coast { display: none; }
  }
</style>
