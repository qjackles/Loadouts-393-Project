package com.loadouts.loadout;

import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.loadouts.loadout.LoadoutDtos.LoadoutResponse;

/** Deterministic recommendations from public loadouts and stored product data. */
@Service
public class LoadoutSuggestionService {
  private final LoadoutRepository loadouts;
  private final ProductRepository products;
  private final LoadoutAccess access;

  public LoadoutSuggestionService(LoadoutRepository loadouts,ProductRepository products,LoadoutAccess access){
    this.loadouts=loadouts;this.products=products;this.access=access;
  }

  @Transactional(readOnly=true)
  public List<LoadoutResponse> suggestions(UUID id,UUID actor){
    Loadout source=access.readable(id,actor);
    if(!LoadoutAccess.publicRead(source))return List.of();
    List<Loadout> candidates=loadouts.findPublic().stream()
        .filter(candidate->!candidate.getId().equals(id) && LoadoutAccess.publicRead(candidate)).toList();
    if(candidates.isEmpty())return List.of();

    List<Product> sourceProducts=products.findByLoadoutIdOrderByCreatedAtAsc(id);
    Set<String> sourceNames=names(sourceProducts);
    LoadoutResponse sourceCard=LoadoutService.map(source,sourceProducts);
    Map<UUID,List<Product>> candidateProducts=products.findForLoadouts(candidates.stream().map(Loadout::getId).toList())
        .stream().collect(Collectors.groupingBy(product->product.getLoadout().getId()));
    String category=normalizeCategory(source.getCategory());

    return candidates.stream().map(candidate->{
      List<Product> parts=candidateProducts.getOrDefault(candidate.getId(),List.of());
      LoadoutResponse card=LoadoutService.map(candidate,parts);
      Set<String> candidateNames=names(parts);
      int shared=(int)candidateNames.stream().filter(sourceNames::contains).count();
      int union=sourceNames.size()+candidateNames.size()-shared;
      double overlap=union==0?0:(double)shared/union;
      boolean sameCategory=!category.isEmpty() && category.equals(normalizeCategory(candidate.getCategory()));
      return new Ranked(card,sameCategory,overlap,priceProximity(sourceCard,card));
    }).filter(item->item.sameCategory() || item.overlap()>0)
      .sorted(Comparator.comparing(Ranked::sameCategory).reversed()
          .thenComparing(Comparator.comparingDouble(Ranked::overlap).reversed())
          .thenComparing(Comparator.comparingDouble(Ranked::priceProximity).reversed())
          .thenComparing(item->item.card().createdAt(),Comparator.reverseOrder())
          .thenComparing(item->item.card().id()))
      .limit(4).map(Ranked::card).toList();
  }

  private record Ranked(LoadoutResponse card,boolean sameCategory,double overlap,double priceProximity){}

  private static Set<String> names(List<Product> products){
    return products.stream().map(product->normalizeName(product.getName())).filter(name->!name.isEmpty())
        .collect(Collectors.toSet());
  }
  static String normalizeName(String name){
    if(name==null)return "";
    return name.toLowerCase(Locale.ROOT).strip().replaceAll("['’]","")
        .replaceAll("[\\p{Punct}\\p{P}]"," ").replaceAll("\\s+"," ").strip();
  }
  private static String normalizeCategory(String category){
    return category==null?"":category.strip().toLowerCase(Locale.ROOT);
  }
  private static double priceProximity(LoadoutResponse source,LoadoutResponse candidate){
    if(!fullyPriced(source) || !fullyPriced(candidate))return 0;
    double a=source.knownTotal().doubleValue(),b=candidate.knownTotal().doubleValue();
    return Math.max(0,1-Math.abs(a-b)/Math.max(1,Math.max(a,b)));
  }
  private static boolean fullyPriced(LoadoutResponse card){
    return card.pricedCount()>0 && card.missingPriceCount()==0;
  }
}
